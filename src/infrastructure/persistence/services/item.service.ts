import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import type {
  DataSource,
  EntityManager,
  UpdateResult,
  SelectQueryBuilder,
} from 'typeorm';
import { DeadlineHelper } from '../helpers';
import {
  Action,
  Decision,
  ExtractionRun,
  Item,
  ItemRevision,
  ItemShare,
  Meeting,
  User,
} from '../entities';
import type {
  ItemFields,
  ItemAccess,
  ItemRequest,
  ItemRow,
  ItemWrite,
} from '../types';

@Injectable()
export class ItemService {
  constructor(@InjectDataSource() private readonly source: DataSource) {}

  // The inbox, meeting results and direct reads share the same access check.
  private visibleItems(
    db: EntityManager,
    { organizationId, userId }: Omit<ItemRequest, 'itemId'>,
  ): SelectQueryBuilder<Item> {
    return db
      .createQueryBuilder(Item, 'i')
      .innerJoin(Meeting, 'm', 'm.id = i.meetingId')
      .innerJoin(
        ExtractionRun,
        'run',
        "run.meetingId = i.meetingId AND run.status = 'completed'",
      )
      .innerJoin(
        User,
        'viewer',
        'viewer.organizationId = :organizationId AND viewer.id = :userId',
        { organizationId, userId },
      )
      .leftJoin(
        'meeting_readers',
        'reader',
        'reader.meeting_id = i.meetingId AND reader.user_id = viewer.id',
      )
      .leftJoin(
        ItemShare,
        'grant_row',
        'grant_row.itemId = i.id AND grant_row.recipientId = viewer.id AND grant_row.revokedAt IS NULL',
      )
      .where(
        '(reader.user_id IS NOT NULL OR grant_row.recipientId IS NOT NULL)',
      );
  }

  // The exercise uses French meeting time, independent of the database and browser zones.
  private static readonly deadline = `to_char(i.deadline AT TIME ZONE '${DeadlineHelper.timeZone}', 'YYYY-MM-DD"T"HH24:MI')`;

  private static readonly permissions = `
    m.owner_id = viewer.id AS "canReview",
    m.owner_id = viewer.id OR grant_row.recipient_id IS NOT NULL AS "canEdit",
    m.owner_id = viewer.id OR (
      i.type = 'action' AND i.review = 'confirmed' AND viewer.id = ANY(i.assignee_ids)
    ) AS "canShare",
    i.review='confirmed' AND i.work_status IS NOT NULL AND i.work_status<>'cancelled'
      AND (m.owner_id=viewer.id OR viewer.id=ANY(i.assignee_ids)) AS "canComplete",
    i.review='confirmed' AND i.type='action' AND m.owner_id=viewer.id AS "canCancel"
  `;

  private static readonly actionWork = `
    CASE WHEN i.type='action' THEN jsonb_build_object(
      'status',i.work_status,'changedAt',i.status_changed_at,
      'canComplete',i."canComplete",'canCancel',i."canCancel",
      'blockers',COALESCE((
        SELECT jsonb_agg(jsonb_build_object('id',c.source_id,'version',c.source_version,
          'summary',c.source_summary) ORDER BY c.source_id)
        FROM visible_action_context c
        WHERE c.target_id=i.id AND c.user_id=i.viewer_id AND c.kind='BLOCKS'
      ),'[]'),
      'proposal',CASE WHEN i.status_changed_at IS NULL THEN (
        SELECT jsonb_build_object('status',c.proposed_status,'summary',c.observation)
        FROM visible_action_context c JOIN meetings reported ON reported.id=c.source_meeting_id
        WHERE c.target_id=i.id AND c.user_id=i.viewer_id AND c.kind='UPDATES'
        ORDER BY reported.started_at DESC LIMIT 1
      ) END
    ) END AS work
  `;

  async read(
    viewer: Pick<ItemRequest, 'organizationId' | 'userId'>,
    scope: { meetingId: string } | { itemId: string } | { inbox: true },
  ): Promise<ItemRow[]> {
    const visible = this.visibleItems(this.source.manager, viewer)
      .select('i.*')
      .addSelect('viewer.id', 'viewer_id')
      .addSelect(ItemService.permissions)
      .addSelect(
        "CASE WHEN reader.user_id IS NOT NULL THEN run.result->'items'->(i.position - 1) END",
        'original',
      );
    if ('meetingId' in scope) {
      visible.andWhere(
        'i.meetingId = :meetingId AND reader.user_id IS NOT NULL',
        scope,
      );
    } else if ('itemId' in scope) {
      visible.andWhere('i.id = :itemId', scope);
    } else {
      visible.andWhere('grant_row.recipientId IS NOT NULL');
    }

    // Project private evidence, recipients and revision history in the same access snapshot.
    return this.source
      .createQueryBuilder()
      .addCommonTableExpression(visible, 'visible')
      .from('visible', 'i')
      .select(
        `i.id, i.type, i.version, i.summary, i.assignees, i.review,
        ${ItemService.deadline} AS deadline,
        ${ItemService.actionWork}, i."canEdit", i."canReview", i."canShare",
        i.original->'evidence' AS evidence,
        CASE WHEN i.review = 'pending' THEN i.original->>'reviewReason' END AS "reviewReason",
        CASE WHEN i."canShare" THEN (
          SELECT COALESCE(jsonb_agg(jsonb_build_object('id', u.id, 'name', u.name) ORDER BY u.name), '[]')
          FROM item_shares s JOIN users u ON u.id = s.recipient_id
          WHERE s.item_id = i.id AND s.revoked_at IS NULL AND (i."canReview" OR s.grantor_id = i.viewer_id)
        ) END AS recipients,
        CASE WHEN i."canReview" THEN (
          SELECT COALESCE(jsonb_agg(jsonb_build_object('actor', u.name, 'at', r.changed_at,
            'before', r.previous_fields, 'after', r.next_fields) ||
            CASE WHEN r.transition IS NULL THEN '{}'::jsonb ELSE jsonb_build_object('transition',
              jsonb_build_object('from',r.transition->'from','to',r.transition->'to',
                'override',EXISTS (
                  SELECT 1 FROM jsonb_array_elements(r.transition->'override') acknowledged
                  JOIN items prerequisite ON prerequisite.id=acknowledged->>'id'
                  JOIN meeting_readers reader ON reader.meeting_id=prerequisite.meeting_id
                    AND reader.user_id=i.viewer_id
                ))) END
            ORDER BY r.version DESC), '[]')
          FROM item_revisions r JOIN users u ON u.id = r.actor_id WHERE r.item_id = i.id
        ) END AS history
      `,
      )
      .orderBy('i.meeting_id')
      .addOrderBy('i.position')
      .getRawMany<ItemRow>();
  }

  async write(
    input: ItemRequest,
    change: (db: EntityManager, item: ItemAccess) => Promise<ItemWrite>,
  ): Promise<ItemWrite> {
    return this.source.transaction(async (db) => {
      const target = this.visibleItems(db, input).andWhere(
        'i.id = :itemId AND i.organizationId = :organizationId',
        { itemId: input.itemId },
      );
      const locked = await target
        .clone()
        .select('i.id', 'id')
        .setLock('pessimistic_write', undefined, ['i'])
        .getRawOne<Pick<Item, 'id'>>();
      if (!locked) return 'missing';

      // Recheck grants in a fresh snapshot after waiting for any concurrent write.
      const item = await target
        .select('i.version', 'version')
        .addSelect('i.workStatus', 'workStatus')
        .addSelect('i.type', 'type')
        .addSelect(
          `jsonb_build_object('summary', i.summary, 'review', i.review, 'assignees', i.assignees,
          'deadline', ${ItemService.deadline})`,
          'fields',
        )
        .addSelect('i.assigneeIds', 'assigneeIds')
        .addSelect('m.ownerId', 'ownerId')
        .addSelect(ItemService.permissions)
        .getRawOne<ItemAccess>();
      return item ? change(db, item) : 'missing';
    });
  }

  async revise(
    db: EntityManager,
    { itemId, userId }: ItemRequest,
    item: ItemAccess,
    change:
      | { fields: ItemFields; assigneeIds: string[] }
      | NonNullable<ItemRevision['transition']>,
  ): Promise<ItemWrite> {
    const version = item.version + 1;
    const changedAt = new Date();
    const criteria = { id: itemId, version: item.version };
    let result: UpdateResult;
    if ('from' in change) {
      result = await db.update(Action, criteria, {
        workStatus: change.to,
        statusChangedAt: changedAt,
        version,
      });
    } else {
      const { summary, review, assignees, deadline } = change.fields;
      const common = { summary, review, version };
      if (item.type === 'decision') {
        result = await db.update(Decision, criteria, common);
      } else {
        const instant = deadline
          ? (await DeadlineHelper.resolve(db, [deadline])).get(deadline)
          : null;
        if (instant === undefined) return 'invalid';
        result = await db.update(Action, criteria, {
          ...common,
          assignees,
          assigneeIds: change.assigneeIds,
          deadline: instant,
        });
      }
    }
    if (result.affected !== 1) return 'conflict';

    await db.insert(ItemRevision, {
      itemId,
      version,
      actorId: userId,
      changedAt,
      previousFields: item.fields,
      nextFields: 'fields' in change ? change.fields : item.fields,
      transition: 'fields' in change ? null : change,
    });
    return 'ok';
  }
}
