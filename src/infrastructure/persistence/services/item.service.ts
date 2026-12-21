import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import type { DataSource, EntityManager } from 'typeorm';
import type { ItemAccess, ItemRequest, ItemRow, ItemWrite } from '../types';

@Injectable()
export class ItemService {
  constructor(@InjectDataSource() private readonly source: DataSource) {}

  // The inbox, meeting results and direct reads share the same access check.
  private static readonly visibleItems = `
    FROM items i
    JOIN meetings m ON m.id = i.meeting_id
    JOIN extraction_runs run ON run.meeting_id = i.meeting_id AND run.status = 'completed'
    JOIN users viewer ON viewer.organization_id = $1 AND viewer.id = $2
    LEFT JOIN meeting_readers reader
      ON reader.meeting_id = i.meeting_id AND reader.user_id = viewer.id
    LEFT JOIN item_shares grant_row
      ON grant_row.item_id = i.id AND grant_row.recipient_id = viewer.id AND grant_row.revoked_at IS NULL
    WHERE (reader.user_id IS NOT NULL OR grant_row.recipient_id IS NOT NULL)
  `;

  private static readonly permissions = `
    m.owner_id = viewer.id AS "canReview",
    m.owner_id = viewer.id OR grant_row.recipient_id IS NOT NULL AS "canEdit",
    m.owner_id = viewer.id OR (
      i.type = 'action' AND i.fields->>'review' = 'confirmed' AND viewer.id = ANY(i.assignee_ids)
    ) AS "canShare",
    i.fields->>'review'='confirmed' AND i.work_status IS NOT NULL AND i.work_status<>'cancelled'
      AND (m.owner_id=viewer.id OR viewer.id=ANY(i.assignee_ids)) AS "canComplete",
    i.fields->>'review'='confirmed' AND i.type='action' AND m.owner_id=viewer.id AS "canCancel"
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
    const filter =
      'meetingId' in scope
        ? 'i.meeting_id=$3 AND reader.user_id IS NOT NULL'
        : 'itemId' in scope
          ? 'i.id=$3'
          : 'grant_row.recipient_id IS NOT NULL';
    const params = [viewer.organizationId, viewer.userId];
    if ('meetingId' in scope) params.push(scope.meetingId);
    else if ('itemId' in scope) params.push(scope.itemId);
    return this.source.query<ItemRow[]>(
      `
      WITH visible AS (
        SELECT i.*, viewer.id AS viewer_id, ${ItemService.permissions},
          CASE WHEN reader.user_id IS NOT NULL THEN run.result->'items'->(i.position - 1) END AS original
        ${ItemService.visibleItems} AND ${filter}
      )
      SELECT i.id, i.type, i.version, i.fields->>'summary' AS summary,
        i.fields->>'timing' AS timing, i.fields->>'condition' AS condition,
        i.fields->'assignees' AS assignees, i.fields->>'review' AS review,
        ${ItemService.actionWork}, i."canEdit", i."canReview", i."canShare",
        i.original->'evidence' AS evidence,
        CASE WHEN i.fields->>'review' = 'pending' THEN i.original->>'reviewReason' END AS "reviewReason",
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
      FROM visible i ORDER BY i.meeting_id, i.position
      `,
      params,
    );
  }

  async write(
    input: ItemRequest,
    change: (db: EntityManager, item: ItemAccess) => Promise<ItemWrite>,
  ): Promise<ItemWrite> {
    return this.source.transaction(async (db) => {
      const params = [input.organizationId, input.userId, input.itemId];
      const target = `${ItemService.visibleItems} AND i.id = $3 AND i.organization_id = $1`;
      const locked = await db.query<{ id: string }[]>(
        `SELECT i.id ${target} FOR UPDATE OF i`,
        params,
      );
      if (!locked.length) return 'missing';

      // Recheck grants in a fresh snapshot after waiting for any concurrent write.
      const [item] = await db.query<ItemAccess[]>(
        `SELECT i.version, i.work_status AS status, i.fields->>'review' AS review, ${ItemService.permissions} ${target}`,
        params,
      );
      return item ? change(db, item) : 'missing';
    });
  }
}
