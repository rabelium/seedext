import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
} from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { QueryHandler } from '@rabelium/cqrs';
import neo4j, { type Driver } from 'neo4j-driver';
import { Pool } from 'pg';
import { neo4jConfig, postgresqlConfig } from './configuration/index.js';

@Injectable()
export class Databases implements OnModuleDestroy {
  readonly postgres: Pool;
  readonly graph: Driver;

  constructor(
    @Inject(postgresqlConfig.KEY) postgres: ConfigType<typeof postgresqlConfig>,
    @Inject(neo4jConfig.KEY)
    private readonly graphConfig: ConfigType<typeof neo4jConfig>,
  ) {
    this.postgres = new Pool({
      ...postgres,
      max: 8,
      connectionTimeoutMillis: 1500,
      statement_timeout: 1800,
    });
    this.graph = neo4j.driver(
      graphConfig.uri,
      neo4j.auth.basic(graphConfig.user, graphConfig.password),
      {
        connectionTimeout: 1200,
        connectionAcquisitionTimeout: 1200,
        maxTransactionRetryTime: 0,
      },
    );
    this.postgres.on('error', () =>
      Logger.error('Idle connection failed', 'Postgres'),
    );
  }

  @QueryHandler('health.infrastructure.v1')
  async ping() {
    await Promise.all([
      this.postgres.query('SELECT 1'),
      this.graph.executeQuery(
        'RETURN 1',
        {},
        {
          database: this.graphConfig.database,
          routing: neo4j.routing.READ,
        },
      ),
    ]);
    return true;
  }

  async onModuleDestroy() {
    await Promise.all([this.postgres.end(), this.graph.close()]);
  }
}
