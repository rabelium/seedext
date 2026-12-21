import { setTimeout as delay } from 'node:timers/promises';
import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { QueryHandler, CommandHandler } from '@rabelium/cqrs';
import type { DataSource, EntityManager, SelectQueryBuilder } from 'typeorm';
import { GraphService, type RelationshipRow } from '../graph';
import type { MeetingRequest } from '../persistence';
import {
  GraphOutbox,
  Item,
  Meeting,
  RelationReview,
  User,
} from '../persistence/entities';

@Injectable()
export class RelationshipHandler {
  constructor(
    @InjectDataSource() private readonly db: DataSource,
    private readonly graph: GraphService,
  ) {}

  // Item-only recipients cannot open a meeting or infer its other activity.
  private scope(db: EntityManager): SelectQueryBuilder<Meeting> {
    return db
      .createQueryBuilder(Meeting, 'm')
      .innerJoin(
        Meeting,
        'anchor',
        'anchor.organizationId = m.organizationId AND anchor.id = :meetingId',
      )
      .innerJoin('meeting_readers', 'reader', 'reader.meeting_id = m.id')
      .innerJoin(User, 'viewer', 'viewer.id = reader.user_id')
      .where('viewer.organizationId = :organizationId AND viewer.id = :userId')
      .select('m.id', 'id')
      .addSelect('m.title', 'title')
      .addSelect('m.startedAt', 'started_at')
      .addSelect('m.ownerId', 'owner_id');
  }

  private static readonly permitted = `
      SELECT r.*, a.title AS source_title, a.started_at AS source_time,
        b.title AS target_title, b.started_at AS target_time, a.owner_id=:userId AS owner,
        r.cancelled OR r.suggested OR (r.pending AND NOT EXISTS (
          SELECT 1 FROM relation_reviews WHERE relation_id=r.id
        )) AS reviewable
      FROM current_relations r
      JOIN visible a ON a.id=r.source_meeting_id
      JOIN visible b ON b.id=r.target_meeting_id
  `;

  private static readonly validAnchor = `
    (:itemId::varchar IS NULL OR EXISTS (
      SELECT 1 FROM items i
      JOIN extraction_runs run ON run.meeting_id=i.meeting_id AND run.status='completed'
      WHERE i.meeting_id=:meetingId AND i.id=:itemId AND i.review='confirmed'
    ))
  `;

  @QueryHandler('store.relationships.list.v1')
  list(
    input: MeetingRequest & { relationId?: string },
  ): Promise<RelationshipRow[] | null> {
    return this.read(input, { relationId: input.relationId });
  }

  @QueryHandler('store.relationships.traverse.v1')
  traverse(
    input: MeetingRequest & { itemId: string },
  ): Promise<RelationshipRow[] | null> {
    return this.read(input, { itemId: input.itemId });
  }

  private async read(
    { organizationId, userId, meetingId }: MeetingRequest,
    { relationId, itemId }: { relationId?: string; itemId?: string },
  ): Promise<RelationshipRow[] | null> {
    const visible = this.db
      .createQueryBuilder()
      .addCommonTableExpression(this.scope(this.db.manager), 'visible')
      .from('visible', 'meeting')
      .setParameters({
        organizationId,
        userId,
        meetingId,
        itemId: itemId ?? null,
      });
    // Reviewing a known ID needs only the authorized relational record.
    let ids: string[] | null = relationId ? [relationId] : null;
    let version: number | null = null;
    let allowed: string[] | null = null;
    if (!relationId) {
      const scope = await visible
        .clone()
        .select('array_agg(meeting.id ORDER BY meeting.id)', 'allowed')
        .addSelect(
          (qb) =>
            qb
              .select('job.version')
              .from(GraphOutbox, 'job')
              .where('job.version = job.published'),
          'version',
        )
        .having('bool_or(meeting.id = :meetingId)')
        .andHaving(RelationshipHandler.validAnchor)
        .getRawOne<{ allowed: string[]; version: number | null }>();
      if (!scope) return null;
      version = scope.version;
      allowed = scope.allowed;
      if (version !== null) {
        // Leave time for the authorized SQL read within the CQRS deadline,
        // including the first traversal after Neo4j restarts.
        ids = await Promise.race([
          this.graph.relationships(meetingId, allowed, version, itemId),
          delay(1000, null, { ref: false }),
        ]).catch(() => null);
      }
    }

    // Recheck the root and every grant after traversal. If the graph version
    // or meeting access changed, rebuild paths from the current authorized links.
    const row = await visible
      .addCommonTableExpression(RelationshipHandler.permitted, 'permitted')
      .addCommonTableExpression(
        `
      SELECT r.id,r.kind,r.evidence,coalesce(link.detected_in,r.source_meeting_id) AS "evidenceMeetingId",r.reason,r.pending,r.reviewable AS suggested,r.owner,
        r.source_status AS "sourceStatus",r.target_status AS "targetStatus",
        jsonb_build_object('meetingId',r.source_meeting_id,'title',r.source_title,'startedAt',r.source_time,
          'itemId',s.id,'type',s.type,'summary',coalesce(r.observation,s.summary)) AS source,
        jsonb_build_object('meetingId',r.target_meeting_id,'title',r.target_title,'startedAt',r.target_time,
          'itemId',t.id,'type',t.type,'summary',t.summary) AS target
      FROM permitted r
      JOIN item_relations link ON link.id=r.id
      JOIN items t ON t.id=r.target_id
      LEFT JOIN items s ON s.id=r.source_id
      WHERE (CASE WHEN :itemId::varchar IS NULL THEN r.source_meeting_id=:meetingId OR r.target_meeting_id=:meetingId
        ELSE r.kind<>'UPDATES' AND NOT (r.pending OR r.suggested OR r.cancelled) END)
        AND (:ids::varchar[] IS NULL OR r.id=ANY(:ids)
          OR (:version::int IS NOT NULL AND ((SELECT version FROM graph_outbox)<>:version
            OR (SELECT array_agg(id ORDER BY id) FROM visible) IS DISTINCT FROM :allowed::varchar[])))
      ORDER BY r.source_time,r.target_time,r.evidence,t.position,r.id
      `,
        'links',
      )
      .select("coalesce((SELECT jsonb_agg(links) FROM links),'[]')", 'links')
      .where('meeting.id = :meetingId')
      .andWhere(RelationshipHandler.validAnchor)
      .setParameters({ ids, version, allowed })
      .getRawOne<{ links: RelationshipRow[] }>();
    return row?.links ?? null;
  }

  @CommandHandler('store.relationships.review.v1')
  async review(
    input: MeetingRequest & { relationId: string; accept: boolean },
  ): Promise<boolean> {
    return this.db.transaction(async (db) => {
      const reviewable = db
        .createQueryBuilder()
        .addCommonTableExpression(this.scope(db), 'visible')
        .addCommonTableExpression(RelationshipHandler.permitted, 'permitted')
        .from('permitted', 'r')
        .where('r.id = :relationId AND r.source_meeting_id = :meetingId')
        .andWhere('r.owner AND r.reviewable')
        .setParameters(input);

      // Serialize competing reviews and completion of the dependent action.
      const locked = await reviewable
        .clone()
        .innerJoin(Item, 'target', 'target.id = r.target_id')
        .select('target.id', 'id')
        .setLock('pessimistic_write', undefined, ['target'])
        .getRawOne<Pick<Item, 'id'>>();
      if (!locked) return false;

      // Re-evaluate the link and grants in the insert after acquiring the lock.
      const result = await db
        .createQueryBuilder()
        .insert()
        .into(RelationReview, ['relationId', 'accepted', 'actorId'])
        .valuesFromSelect(
          reviewable
            .select(['r.id', ':accept', ':userId'])
            .andWhere('(NOT :accept OR NOT (r.pending OR r.cancelled))'),
        )
        .orIgnore()
        .returning(['relationId'])
        .execute();
      return result.raw.length === 1;
    });
  }
}
