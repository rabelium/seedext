import { setTimeout as delay } from 'node:timers/promises';
import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import type { DataSource } from 'typeorm';
import { ExtractionRun, TranscriptTurn } from '../persistence/entities';
import type { ExtractionJob, ExtractionResult } from './types';
import { ExtractionHelper } from './helpers';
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
  ) {}

  onApplicationBootstrap(): void {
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
        SELECT meeting_id FROM extraction_runs
        WHERE status = 'queued'
           OR (status = 'processing' AND started_at < now() - interval '90 seconds')
        ORDER BY meeting_id
        FOR UPDATE SKIP LOCKED LIMIT 1
      ), claimed AS (
        UPDATE extraction_runs r SET status = 'processing',
          started_at = now(), attempt = attempt + 1, provider = $1
        FROM next WHERE r.meeting_id = next.meeting_id
        RETURNING r.meeting_id AS "meetingId", r.attempt
      )
      SELECT * FROM claimed
    `,
      [this.extractor.version],
    );
    return job;
  }

  private async process(
    job: ExtractionJob,
    shutdown: AbortSignal,
  ): Promise<void> {
    const criteria = { ...job, status: 'processing' as const };
    const turns = await this.source.getRepository(TranscriptTurn).find({
      where: { meetingId: job.meetingId },
      order: { position: 'ASC' },
      select: {
        position: true,
        speaker: true,
        startMs: true,
        endMs: true,
        text: true,
      },
    });
    const fingerprint = ExtractionHelper.fingerprint(turns);
    const input = { ...job, turns, fingerprint };
    let result: ExtractionResult | undefined;
    try {
      const signal = AbortSignal.any([shutdown, AbortSignal.timeout(60000)]);
      const output = await this.extractor.extract(input, signal);
      signal.throwIfAborted();
      result = ExtractionHelper.validate(input, output);
    } catch {
      if (shutdown.aborted) {
        await this.source.getRepository(ExtractionRun).update(criteria, {
          status: 'queued',
          startedAt: null,
          provider: null,
        });
        return;
      }
      // Provider exceptions may contain transcript text. Keep them out of logs and responses.
      this.logger.warn(
        `Extraction failed for ${job.meetingId} on attempt ${job.attempt}`,
      );
    }
    await this.source.getRepository(ExtractionRun).update(criteria, {
      status: result ? 'completed' : 'failed',
      fingerprint,
      finishedAt: new Date(),
      result: result ?? null,
    });
  }
}
