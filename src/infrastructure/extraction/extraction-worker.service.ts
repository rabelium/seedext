import { setTimeout as delay } from 'node:timers/promises';
import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { IsNull, type DataSource } from 'typeorm';
import {
  ExtractionAttempt,
  ExtractionRun,
  Meeting,
  MeetingParticipant,
  User,
  TranscriptTurn,
} from '../persistence/entities';
import { DeadlineHelper } from '../persistence/helpers';
import type {
  ExtractionInput,
  ExtractionJob,
  PendingExtraction,
  ExtractionUsage,
} from './types';
import { ExtractionHelper } from './helpers';
import { RelationshipDetectionService } from './relationship-detection.service';
import { RetrievalService } from './retrieval.service';
import { TranscriptExtractor } from './transcript-extractor.port';

@Injectable()
export class ExtractionWorkerService
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger = new Logger(ExtractionWorkerService.name);
  private readonly shutdown = new AbortController();
  private task?: Promise<void>;

  constructor(
    @InjectDataSource() private readonly source: DataSource,
    private readonly extractor: TranscriptExtractor,
    private readonly relationships: RelationshipDetectionService,
    private readonly retrieval: RetrievalService,
  ) {}

  onApplicationBootstrap(): void {
    if (!this.extractor.enabled) {
      this.logger.log('No active extraction provider in this process.');
      return;
    }
    this.logger.log(
      `Listening for queued meetings with ${this.extractor.version}.`,
    );
    this.task = this.run(this.shutdown.signal);
  }

  async onModuleDestroy(): Promise<void> {
    this.shutdown.abort();
    await this.task;
  }

  private async run(signal: AbortSignal): Promise<void> {
    while (!signal.aborted) {
      try {
        const job = await this.claim();
        if (job) {
          await this.process(job, signal);
          continue;
        }
        const detection = await this.relationships.claim();
        if (detection) {
          try {
            await this.relationships.process(detection, signal, (usage) =>
              this.checkpoint(detection, 'relationships', usage),
            );
          } catch {
            if (!signal.aborted)
              this.logger.warn(
                'Relationship detection failed for ' +
                  detection.meetingId +
                  ' on attempt ' +
                  detection.attempt,
              );
            await this.relationships.fail(detection, signal.aborted);
          }
          continue;
        }
      } catch {
        this.logger.warn('Extraction queue unavailable. Retrying shortly.');
      }
      await delay(2000, undefined, { signal }).catch(() => undefined);
    }
  }

  private async claim(): Promise<ExtractionJob | undefined> {
    // Claim in one short statement. An interrupted worker loses its lease
    // after the provider timeout and cannot publish over a newer attempt.
    const [job] = await this.source.query<ExtractionJob[]>(
      `
      WITH next AS (
        SELECT r.meeting_id FROM extraction_runs r JOIN meetings m ON m.id=r.meeting_id
        LEFT JOIN extraction_attempts a ON a.meeting_id=r.meeting_id
          AND a.stage='items' AND a.attempt=r.attempt AND a.outcome IS NULL
        WHERE (r.status = 'queued'
           OR (r.status = 'processing' AND coalesce(a.updated_at,r.started_at) < now() - interval '90 seconds'))
        AND NOT EXISTS (
          SELECT 1 FROM meetings prior
          JOIN meeting_readers reader ON reader.meeting_id=prior.id AND reader.user_id=m.owner_id
          JOIN extraction_runs earlier ON earlier.meeting_id=prior.id
          WHERE prior.organization_id=m.organization_id AND prior.started_at<m.started_at
            AND earlier.status IN ('queued','processing')
        )
        ORDER BY m.started_at,r.meeting_id
        FOR UPDATE OF r SKIP LOCKED LIMIT 1
      ), claimed AS (
        UPDATE extraction_runs r SET status = 'processing',
          started_at = now(), attempt = attempt + 1, provider = $1
        FROM next WHERE r.meeting_id = next.meeting_id
        RETURNING r.meeting_id AS "meetingId", r.attempt
      ), interrupted AS (
        UPDATE extraction_attempts a SET outcome='interrupted',updated_at=now()
        FROM claimed c WHERE a.meeting_id=c."meetingId" AND a.stage='items' AND a.outcome IS NULL
      ), recorded AS (
        INSERT INTO extraction_attempts(meeting_id,attempt,provider)
        SELECT "meetingId",attempt,$1 FROM claimed
      )
      SELECT * FROM claimed
    `,
      [this.extractor.version],
    );
    return job;
  }

  private async loadInput(
    meeting: Meeting,
  ): Promise<Required<ExtractionInput>> {
    const meetingId = meeting.id;
    const turns = await this.source.getRepository(TranscriptTurn).find({
      where: { meetingId },
      order: { position: 'ASC' },
      select: {
        position: true,
        speaker: true,
        startMs: true,
        endMs: true,
        text: true,
      },
    });
    const participants = await this.source
      .createQueryBuilder(User, 'person')
      .innerJoin(
        MeetingParticipant,
        'p',
        'p.userId=person.id AND p.organizationId=person.organizationId',
      )
      .where('p.meetingId = :meetingId', { meetingId })
      .select('person.name', 'name')
      .orderBy('person.name')
      .getRawMany<Pick<User, 'name'>>();
    return {
      title: meeting.title,
      history: await this.retrieval.retrieve(
        this.source.manager,
        meeting,
        turns,
        'items',
      ),
      language: meeting.languages[0] ?? 'fr',
      participants: [...participants, ...meeting.externalParticipants].map(
        (person) => person.name,
      ),
      turns,
      startedAt: meeting.startedAt.toISOString(),
      timeZone: DeadlineHelper.timeZone,
    };
  }

  // Checkpoint each paid response and renew the lease before the next request.
  private async checkpoint(
    job: ExtractionJob,
    stage: ExtractionAttempt['stage'],
    totals: ExtractionUsage,
  ): Promise<void> {
    const update = await this.source.getRepository(ExtractionAttempt).update(
      { ...job, stage, outcome: IsNull() },
      {
        ...totals,
        updatedAt: () => 'now()',
      },
    );
    if (update.affected !== 1) throw new Error('Extraction lease expired');
  }

  private async extract(
    job: ExtractionJob,
    meeting: Meeting,
    input: Required<ExtractionInput>,
    shutdown: AbortSignal,
  ): Promise<PendingExtraction> {
    const totals: ExtractionUsage = {
      inputTokens: 0,
      outputTokens: 0,
      cachedTokens: 0,
      reasoningTokens: 0,
    };
    const { items, profile, relationships } = await this.extractor.extract(
      input,
      shutdown,
      async (usage) => {
        totals.inputTokens += usage.inputTokens;
        totals.outputTokens += usage.outputTokens;
        totals.cachedTokens += usage.cachedTokens;
        totals.reasoningTokens += usage.reasoningTokens;
        await this.checkpoint(job, 'items', totals);
      },
      () =>
        this.retrieval.verify(
          this.source.manager,
          meeting,
          input.history,
          'items',
        ),
    );
    shutdown.throwIfAborted();
    const validated = ExtractionHelper.validate(input, {
      items,
      profile,
      inputTokens: totals.inputTokens,
      outputTokens: totals.outputTokens,
    });
    const deadlines = validated.items.flatMap((item) =>
      item.type === 'action' && item.deadline ? [item.deadline] : [],
    );
    const resolved = await DeadlineHelper.resolve(
      this.source.manager,
      deadlines,
    );
    if (deadlines.some((deadline) => !resolved.has(deadline))) {
      throw new Error('Invalid local deadline');
    }
    return { meeting, input, result: validated, relationships };
  }

  private async process(
    job: ExtractionJob,
    shutdown: AbortSignal,
  ): Promise<void> {
    const criteria = { ...job, status: 'processing' as const };
    let fingerprint: string | null = null;
    let pending: PendingExtraction | undefined;
    try {
      const meeting = await this.source
        .getRepository(Meeting)
        .findOneByOrFail({ id: job.meetingId });
      const input = await this.loadInput(meeting);
      fingerprint = ExtractionHelper.fingerprint(input.turns);
      pending = await this.extract(job, meeting, input, shutdown);
    } catch {
      // Never log provider errors, which can include private transcript text.
      if (!shutdown.aborted)
        this.logger.warn(
          `Extraction failed for ${job.meetingId} on attempt ${job.attempt}`,
        );
    }
    await this.source.transaction(async (db) => {
      let result = pending?.result;
      if (pending) {
        try {
          await this.retrieval.verify(
            db,
            pending.meeting,
            pending.input.history,
            'items',
          );
        } catch {
          this.logger.warn('Extraction context changed for ' + job.meetingId);
          result = undefined;
        }
      }
      const interrupted = shutdown.aborted && !result;
      const outcome = result
        ? 'completed'
        : interrupted
          ? 'interrupted'
          : 'failed';
      const updated = await db.update(
        ExtractionRun,
        criteria,
        interrupted
          ? { status: 'queued', startedAt: null, provider: null }
          : {
              status: result ? 'completed' : 'failed',
              fingerprint,
              finishedAt: new Date(),
              result: result ?? null,
            },
      );
      if (!updated.affected) return;
      if (result && pending?.relationships) {
        // Use a savepoint so a bad link cannot roll back valid outcomes.
        const { meeting, input, relationships } = pending;
        try {
          await db.transaction((manager) =>
            this.relationships.publishCombined(
              manager,
              meeting,
              input,
              relationships,
            ),
          );
        } catch {
          this.logger.warn(
            'Deferring relationship analysis for ' + job.meetingId,
          );
        }
      }
      await db.update(
        ExtractionAttempt,
        { ...job, stage: 'items' },
        {
          outcome,
          updatedAt: () => 'now()',
        },
      );
    });
  }
}
