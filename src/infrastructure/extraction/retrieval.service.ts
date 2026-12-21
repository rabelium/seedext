import { Injectable, Optional } from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import { GraphService, type RetrievalEdge } from '../graph';
import {
  ExtractionRun,
  type ExtractionAttempt,
  Item,
  Meeting,
  GraphOutbox,
} from '../persistence/entities';
import { RetrievalHelper } from './helpers';
import type { RelationshipInput, RetrievedHistory } from './types';

@Injectable()
export class RetrievalService {
  constructor(@Optional() private readonly graph?: GraphService) {}

  private async neighbors(
    db: EntityManager,
    ids: string[],
  ): Promise<RetrievalEdge[]> {
    if (!ids.length) return [];
    if (this.graph) {
      const job = await db.findOneByOrFail(GraphOutbox, { singleton: true });
      if (job.version === job.published) {
        const edges = await this.graph
          .neighbors(ids, job.version)
          .catch(() => null);
        if (edges) return edges;
      }
    }
    // The host CLI has no graph credentials. Stale projections and host jobs
    // use exactly the committed edges that feed the projection.
    return db.query<RetrievalEdge[]>(
      `
      SELECT source_id AS source,target_id AS target FROM current_relations
      WHERE source_id=ANY($1::varchar[]) AND target_id=ANY($1::varchar[])
        AND NOT (suggested OR pending OR cancelled)
    `,
      [ids],
    );
  }

  async candidates(
    db: EntityManager,
    meeting: Meeting,
    {
      query = '',
      ids,
      currentOnly,
    }: { query?: string; ids?: string[]; currentOnly?: boolean } = {},
  ): Promise<RelationshipInput['items']> {
    const candidates = db
      .createQueryBuilder(Item, 'item')
      .innerJoin(Meeting, 'm', 'm.id=item.meetingId')
      .innerJoin(
        ExtractionRun,
        'r',
        "r.meetingId=m.id AND r.status='completed'",
      )
      .innerJoin(
        'meeting_readers',
        'access',
        'access.meeting_id=m.id AND access.user_id=:owner',
      )
      .where('m.organizationId=:org AND (m.id=:id OR m.startedAt < :start)', {
        org: meeting.organizationId,
        id: meeting.id,
        start: meeting.startedAt,
        owner: meeting.ownerId,
      })
      .andWhere("item.review <> 'dismissed'")
      .select('item.id', 'id')
      .addSelect('item.meetingId', 'meetingId')
      .addSelect('m.startedAt', 'startedAt')
      .addSelect('m.title', 'title')
      .addSelect('item.version', 'version')
      .addSelect('item.summary', 'summary')
      .addSelect('item.type', 'type')
      .addSelect('item.assignees', 'assignees')
      .addSelect('item.review', 'review')
      .addSelect('item.deadline', 'deadline')
      .addSelect('item.work_status', 'workStatus')
      .addSelect("r.result->'profile'", 'profile')
      .addSelect(
        `NOT EXISTS (
        SELECT user_id FROM meeting_readers WHERE meeting_id=:id
        EXCEPT SELECT user_id FROM meeting_readers WHERE meeting_id=m.id
      )`,
        'sharedAudience',
      )
      .addSelect(
        `CASE WHEN :query <> '' THEN ts_rank_cd(to_tsvector('simple',item.summary),to_tsquery('simple',:query),32) ELSE 0 END`,
        'relevance',
      )
      .setParameter('query', query)
      .addSelect(
        "r.result->'items'->(item.position-1)->'evidence'",
        'evidence',
      );
    if (ids) candidates.andWhere('item.id = ANY(:ids)', { ids });
    if (currentOnly) candidates.andWhere('m.id=:id');
    return candidates
      .orderBy('m.startedAt', 'DESC')
      .addOrderBy('m.id')
      .addOrderBy('item.position')
      .getRawMany<RelationshipInput['items'][number]>();
  }

  async retrieve(
    db: EntityManager,
    meeting: Meeting,
    turns: RelationshipInput['turns'],
    stage: ExtractionAttempt['stage'],
  ): Promise<RetrievedHistory> {
    const rows = await this.candidates(db, meeting, {
      query: RetrievalHelper.query(turns),
    });
    const earlier = rows.filter((row) => row.meetingId !== meeting.id);
    const allowed =
      stage === 'items' ? earlier.filter((row) => row.sharedAudience) : earlier;
    const ids = allowed.map((item) => item.id);
    const edges = await this.neighbors(db, ids);
    const ranked = RetrievalHelper.rank(
      { meeting, turns, items: allowed },
      edges,
    );
    return {
      items: [...rows.filter((row) => row.meetingId === meeting.id), ...ranked],
      combined: allowed.length === earlier.length,
    };
  }

  async verify(
    db: EntityManager,
    meeting: Meeting,
    history: RetrievedHistory,
    stage: ExtractionAttempt['stage'],
  ): Promise<void> {
    if (!history.items.length) return;
    const rows = await this.candidates(db, meeting, {
      ids: history.items.map((item) => item.id),
    });
    const byId = new Map(rows.map((row) => [row.id, row]));
    for (const item of history.items) {
      const row = byId.get(item.id);
      if (
        !row ||
        row.version !== item.version ||
        (stage === 'items' && !row.sharedAudience)
      )
        throw new Error('Relationship context changed');
    }
  }
}
