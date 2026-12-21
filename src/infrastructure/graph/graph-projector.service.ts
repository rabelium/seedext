import { setTimeout as delay } from 'node:timers/promises';
import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import type { DataSource } from 'typeorm';
import {
  ExtractionRun,
  GraphOutbox,
  Item,
  Meeting,
} from '../persistence/entities';
import { GraphService } from './graph.service';
import { SimulatedRelationshipsService } from './simulated-relationships.service';
import type { GraphSnapshot } from './types';

@Injectable()
export class GraphProjectorService
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger = new Logger(GraphProjectorService.name);
  private readonly shutdown = new AbortController();
  private task?: Promise<void>;

  constructor(
    @InjectDataSource() private readonly db: DataSource,
    private readonly simulator: SimulatedRelationshipsService,
    private readonly graph: GraphService,
  ) {}

  onApplicationBootstrap(): void {
    this.task = this.run(this.shutdown.signal);
  }

  async onModuleDestroy(): Promise<void> {
    this.shutdown.abort();
    await this.task;
  }

  private async run(signal: AbortSignal): Promise<void> {
    const outbox = this.db.getRepository(GraphOutbox);
    let rebuild = true;
    while (!signal.aborted) {
      try {
        const job = await outbox.findOneByOrFail({ singleton: true });
        if (rebuild || job.version !== job.published) {
          const snapshot = await this.snapshot();
          await this.graph.project(snapshot);
          // Never acknowledge a change made during reconciliation or projection.
          await outbox.update(
            { singleton: true, version: snapshot.version },
            { published: snapshot.version },
          );
          rebuild = false;
        }
      } catch (error) {
        this.logger.warn(
          'Relationship projection pending. Retrying. ' +
            (error instanceof Error ? error.name : ''),
        );
      }
      await delay(2000, undefined, { signal }).catch(() => undefined);
    }
  }

  private snapshot(): Promise<GraphSnapshot> {
    return this.db.transaction('REPEATABLE READ', async (db) => {
      await this.simulator.reconcile(db);
      const job = await db.findOneByOrFail(GraphOutbox, { singleton: true });
      const meetings = await db
        .createQueryBuilder(Meeting, 'meeting')
        .innerJoin(ExtractionRun, 'run', 'run.meetingId = meeting.id')
        .where("run.status = 'completed'")
        .select('meeting.id', 'id')
        .addSelect('meeting.organizationId', 'organizationId')
        .getRawMany<GraphSnapshot['meetings'][number]>();
      const items = await db
        .createQueryBuilder(Item, 'item')
        .innerJoin(ExtractionRun, 'run', 'run.meetingId = item.meetingId')
        .where("run.status = 'completed'")
        .andWhere("item.review <> 'dismissed'")
        .select('item.id', 'id')
        .addSelect('item.meetingId', 'meetingId')
        .addSelect('initcap(item.type)', 'label')
        .addSelect('item.version', 'version')
        .addSelect('item.workStatus', 'status')
        .addSelect(
          "run.result->'items'->(item.position - 1)->'evidence'",
          'evidence',
        )
        .getRawMany<GraphSnapshot['items'][number]>();
      const links = await db
        .createQueryBuilder()
        .from('current_relations', 'link')
        .select('link.id', 'id')
        .addSelect(
          "CASE WHEN link.suggested OR link.pending OR link.cancelled THEN 'SUGGESTS' ELSE link.kind END",
          'kind',
        )
        .addSelect('link.source_id', 'sourceId')
        .addSelect('link.source_meeting_id', 'meetingId')
        .addSelect('link.target_id', 'targetId')
        .addSelect('link.evidence', 'evidence')
        .getRawMany<GraphSnapshot['links'][number]>();
      return { version: job.version, meetings, items, links };
    });
  }
}
