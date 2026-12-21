import { setTimeout as delay } from 'node:timers/promises';
import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import type { DataSource } from 'typeorm';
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
    let rebuild = true;
    while (!signal.aborted) {
      try {
        const [job] = await this.db.query<{ version: number }[]>(
          'SELECT version FROM graph_outbox WHERE $1 OR version<>published',
          [rebuild],
        );
        if (job) {
          const snapshot = await this.snapshot();
          await this.graph.project(snapshot);
          // Never acknowledge a change made during reconciliation or projection.
          await this.db.query(
            'UPDATE graph_outbox SET published=$1 WHERE version=$1',
            [snapshot.version],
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
      const [job] = await db.query<{ version: number }[]>(
        'SELECT version FROM graph_outbox',
      );
      const meetings = await db.query<GraphSnapshot['meetings']>(`
      SELECT m.id,m.organization_id AS "organizationId" FROM meetings m
      JOIN extraction_runs r ON r.meeting_id=m.id WHERE r.status='completed'`);
      const items = await db.query<GraphSnapshot['items']>(`
      SELECT i.id,i.meeting_id AS "meetingId",initcap(i.type) AS label,i.version,
        i.work_status AS status,r.result->'items'->(i.position-1)->'evidence' AS evidence
      FROM items i JOIN extraction_runs r ON r.meeting_id=i.meeting_id
      WHERE r.status='completed' AND i.fields->>'review'<>'dismissed'`);
      const links = await db.query<GraphSnapshot['links']>(`
      SELECT id,CASE WHEN suggested OR pending OR cancelled THEN 'SUGGESTS' ELSE kind END AS kind,
        source_id AS "sourceId",source_meeting_id AS "meetingId",target_id AS "targetId",evidence
      FROM current_relations`);
      return { version: job.version, meetings, items, links };
    });
  }
}
