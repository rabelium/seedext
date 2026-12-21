import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { IsNull, type DataSource, type EntityManager } from 'typeorm';
import {
  ExtractionAttempt,
  ExtractionRun,
  Item,
  ItemRelation,
  Meeting,
  TranscriptTurn,
} from '../persistence/entities';
import type {
  ExtractionJob,
  ExtractionUsage,
  RelationshipInput,
} from './types';
import { RelationshipContextHelper, RelationshipHelper } from './helpers';
import { TranscriptExtractor } from './transcript-extractor.port';

@Injectable()
export class RelationshipDetectionService {
  constructor(
    @InjectDataSource() private readonly source: DataSource,
    private readonly extractor: TranscriptExtractor,
  ) {}

  async claim(): Promise<ExtractionJob | undefined> {
    // Wait for earlier readable extractions still in progress. Unrelated
    // meetings and other organizations can continue independently.
    const [job] = await this.source.query<ExtractionJob[]>(
      `
      WITH next AS (
        SELECT r.meeting_id FROM extraction_runs r
        JOIN meetings m ON m.id=r.meeting_id
        LEFT JOIN extraction_attempts a ON a.meeting_id=r.meeting_id
          AND a.stage='relationships' AND a.attempt=r.relationship_attempt AND a.outcome IS NULL
        WHERE r.status='completed' AND (r.relationship_status='queued'
          OR (r.relationship_status='processing' AND a.updated_at<now()-interval '90 seconds'))
        AND NOT EXISTS (
          SELECT 1 FROM meetings prior
          JOIN meeting_readers reader ON reader.meeting_id=prior.id AND reader.user_id=m.owner_id
          JOIN extraction_runs earlier ON earlier.meeting_id=prior.id
          WHERE prior.organization_id=m.organization_id AND prior.started_at<m.started_at
            AND earlier.status IN ('queued','processing')
        )
        ORDER BY m.started_at,m.id FOR UPDATE OF r SKIP LOCKED LIMIT 1
      ), claimed AS (
        UPDATE extraction_runs r SET relationship_status='processing',relationship_attempt=relationship_attempt+1
        FROM next WHERE r.meeting_id=next.meeting_id
        RETURNING r.meeting_id AS "meetingId",r.relationship_attempt AS attempt
      ), interrupted AS (
        UPDATE extraction_attempts a SET outcome='interrupted',updated_at=now()
        FROM claimed c WHERE a.meeting_id=c."meetingId" AND a.stage='relationships' AND a.outcome IS NULL
      ), recorded AS (
        INSERT INTO extraction_attempts(meeting_id,stage,attempt,provider)
        SELECT "meetingId",'relationships',attempt,$1 FROM claimed
      )
      SELECT * FROM claimed`,
      [this.extractor.version],
    );
    return job;
  }

  private async candidates(
    db: EntityManager,
    meeting: Meeting,
  ): Promise<RelationshipInput['items']> {
    return db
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
      .addSelect("r.result->'items'->(item.position-1)->'evidence'", 'evidence')
      .orderBy('m.startedAt', 'DESC')
      .addOrderBy('m.id')
      .addOrderBy('item.position')
      .getRawMany<RelationshipInput['items'][number]>();
  }

  async process(
    job: ExtractionJob,
    signal: AbortSignal,
    record: (usage: ExtractionUsage) => Promise<void>,
  ): Promise<void> {
    const { meetingId, attempt } = job;
    const meeting = await this.source
      .getRepository(Meeting)
      .findOneByOrFail({ id: meetingId });
    const items = await this.candidates(this.source.manager, meeting);
    const turns = await this.source
      .getRepository(TranscriptTurn)
      .find({ where: { meetingId }, order: { position: 'ASC' } });
    const context = RelationshipContextHelper.prepare({
      meeting,
      items,
      turns,
    });
    const links =
      context.positions.size && context.items.length
        ? RelationshipHelper.resolve(
            context,
            await this.extractor.detect(context.payload, signal, record),
          )
        : [];
    signal.throwIfAborted();
    await this.source.transaction(async (db) => {
      const claimed = await db.update(
        ExtractionRun,
        {
          meetingId,
          relationshipAttempt: attempt,
          relationshipStatus: 'processing',
          status: 'completed',
        },
        { relationshipStatus: 'completed' },
      );
      if (!claimed.affected) return;
      // No provider calls while holding locks. Reject stale or revoked context,
      // even when a particular historical item was not returned as an endpoint.
      const current = await this.candidates(db, meeting);
      if (
        current.length !== items.length ||
        current.some(
          (item, index) =>
            item.id !== items[index].id ||
            item.version !== items[index].version,
        )
      )
        throw new Error('Relationship context changed');
      // Keep every human decision, including dismissals. Retire the old
      // unreviewed fixture links only after a successful replacement.
      await this.retireUnreviewedLinks(db, meetingId);
      if (links.length)
        await db
          .createQueryBuilder()
          .insert()
          .into(ItemRelation)
          .values(links)
          .orIgnore()
          .execute();
      await db.update(
        ExtractionAttempt,
        { ...job, stage: 'relationships', outcome: IsNull() },
        { outcome: 'completed', updatedAt: () => 'now()' },
      );
    });
  }

  private async retireUnreviewedLinks(
    db: EntityManager,
    meetingId: string,
  ): Promise<void> {
    // Lock legacy rows before checking reviews in a fresh statement. Otherwise a
    // concurrent review can commit during the delete and be lost to CASCADE.
    const legacy = await db.find(ItemRelation, {
      select: { id: true },
      where: { sourceMeetingId: meetingId, detectedIn: IsNull() },
      lock: { mode: 'pessimistic_write' },
    });
    if (!legacy.length) return;
    await db
      .createQueryBuilder()
      .delete()
      .from(ItemRelation)
      .whereInIds(legacy.map((link) => link.id))
      .andWhere(
        'NOT EXISTS (SELECT 1 FROM relation_reviews v WHERE v.relation_id=item_relations.id)',
      )
      .execute();
  }

  async fail(job: ExtractionJob, interrupted: boolean): Promise<void> {
    await this.source.transaction(async (db) => {
      const update = await db.update(
        ExtractionRun,
        {
          meetingId: job.meetingId,
          relationshipAttempt: job.attempt,
          relationshipStatus: 'processing',
        },
        { relationshipStatus: interrupted ? 'queued' : 'failed' },
      );
      if (update.affected)
        await db.update(
          ExtractionAttempt,
          { ...job, stage: 'relationships' },
          {
            outcome: interrupted ? 'interrupted' : 'failed',
            updatedAt: () => 'now()',
          },
        );
    });
  }
}
