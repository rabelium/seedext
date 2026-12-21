import { setTimeout as delay } from 'node:timers/promises';
import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { QueryHandler, CommandHandler } from '@rabelium/cqrs';
import type { DataSource } from 'typeorm';
import { GraphService, type RelationshipRow } from '../graph';
import type { MeetingRequest } from '../persistence';

@Injectable()
export class RelationshipHandler {
  constructor(
    @InjectDataSource() private readonly db: DataSource,
    private readonly graph: GraphService,
  ) {}

  // Item-only recipients cannot open a meeting or infer its other activity.
  private static readonly scope = `
    SELECT m.id,m.title,m.started_at,m.owner_id
    FROM users viewer
    JOIN meeting_readers reader ON reader.user_id=viewer.id
    JOIN meetings m ON m.id=reader.meeting_id
    JOIN meetings anchor ON anchor.organization_id=m.organization_id AND anchor.id=$3
    WHERE viewer.organization_id=$1 AND viewer.id=$2
  `;

  private static readonly permitted = `
    WITH visible AS (${RelationshipHandler.scope}), permitted AS (
      SELECT r.*, a.title AS source_title, a.started_at AS source_time,
        b.title AS target_title, b.started_at AS target_time, a.owner_id=$2 AS owner,
        r.cancelled OR r.suggested OR (r.pending AND NOT EXISTS (
          SELECT 1 FROM relation_reviews WHERE relation_id=r.id
        )) AS reviewable
      FROM current_relations r
      JOIN visible a ON a.id=r.source_meeting_id
      JOIN visible b ON b.id=r.target_meeting_id
    )
  `;

  private static readonly validAnchor = `
    ($4::varchar IS NULL OR EXISTS (
      SELECT 1 FROM items i
      JOIN extraction_runs run ON run.meeting_id=i.meeting_id AND run.status='completed'
      WHERE i.meeting_id=$3 AND i.id=$4 AND i.fields->>'review'='confirmed'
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
    const params = [organizationId, userId, meetingId, itemId ?? null];
    // Reviewing a known ID needs only the authorized relational record.
    let ids: string[] | null = relationId ? [relationId] : null;
    let version: number | null = null;
    let allowed: string[] | null = null;
    if (!relationId) {
      const [scope] = await this.db.query<
        { allowed: string[]; version: number | null }[]
      >(
        `WITH visible AS (${RelationshipHandler.scope})
         SELECT array_agg(id ORDER BY id) AS allowed,
           (SELECT version FROM graph_outbox WHERE version=published) AS version
         FROM visible HAVING bool_or(id=$3) AND ${RelationshipHandler.validAnchor}`,
        params,
      );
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
    const [row] = await this.db.query<{ links: RelationshipRow[] }[]>(
      `
    ${RelationshipHandler.permitted}, links AS (
      SELECT r.id,r.kind,r.evidence,r.reason,r.pending,r.reviewable AS suggested,r.owner,
        r.source_status AS "sourceStatus",r.target_status AS "targetStatus",
        jsonb_build_object('meetingId',r.source_meeting_id,'title',r.source_title,'startedAt',r.source_time,
          'itemId',s.id,'type',s.type,'summary',coalesce(r.observation,s.fields->>'summary')) AS source,
        jsonb_build_object('meetingId',r.target_meeting_id,'title',r.target_title,'startedAt',r.target_time,
          'itemId',t.id,'type',t.type,'summary',t.fields->>'summary') AS target
      FROM permitted r
      JOIN items t ON t.id=r.target_id
      LEFT JOIN items s ON s.id=r.source_id
      WHERE (CASE WHEN $4::varchar IS NULL THEN r.source_meeting_id=$3 OR r.target_meeting_id=$3
        ELSE r.kind<>'UPDATES' AND NOT (r.pending OR r.suggested OR r.cancelled) END)
        AND ($5::varchar[] IS NULL OR r.id=ANY($5)
          OR ($6::int IS NOT NULL AND ((SELECT version FROM graph_outbox)<>$6
            OR (SELECT array_agg(id ORDER BY id) FROM visible) IS DISTINCT FROM $7::varchar[])))
      ORDER BY r.source_time,r.target_time,r.evidence,t.position,r.id
    )
    SELECT coalesce((SELECT jsonb_agg(links) FROM links),'[]') AS links
    FROM visible WHERE id=$3 AND ${RelationshipHandler.validAnchor}`,
      [...params, ids, version, allowed],
    );
    return row?.links ?? null;
  }

  @CommandHandler('store.relationships.review.v1')
  async review(
    input: MeetingRequest & { relationId: string; accept: boolean },
  ): Promise<boolean> {
    const params = [
      input.organizationId,
      input.userId,
      input.meetingId,
      input.relationId,
    ];
    return this.db.transaction(async (db) => {
      // Serialize competing reviews and completion of the dependent action.
      // Re-evaluate the link and grants after acquiring the target lock.
      const locked = await db.query<{ id: string }[]>(
        `
        ${RelationshipHandler.permitted}
        SELECT t.id FROM permitted r JOIN items t ON t.id=r.target_id
        WHERE r.id=$4 AND r.source_meeting_id=$3 AND r.owner AND r.reviewable
        FOR UPDATE OF t`,
        params,
      );
      if (!locked.length) return false;
      const result = await db.query<{ id: string }[]>(
        `
        ${RelationshipHandler.permitted}, saved AS (
          INSERT INTO relation_reviews(relation_id,actor_id,accepted)
          SELECT r.id,$2,$5 FROM permitted r
          WHERE r.id=$4 AND r.source_meeting_id=$3 AND r.owner AND r.reviewable
            AND (NOT $5 OR NOT (r.pending OR r.cancelled))
          ON CONFLICT DO NOTHING RETURNING relation_id AS id
        ) SELECT id FROM saved`,
        [...params, input.accept],
      );
      return result.length === 1;
    });
  }
}
