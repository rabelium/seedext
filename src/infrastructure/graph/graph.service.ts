import { Inject, Injectable, type OnModuleDestroy } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import neo4j, { type Driver } from 'neo4j-driver';
import { graphConfig } from '../configuration';

@Injectable()
export class GraphService implements OnModuleDestroy {
  private readonly graph: Driver;

  constructor(
    @Inject(graphConfig.KEY)
    private readonly config: ConfigType<typeof graphConfig>,
  ) {
    this.graph = neo4j.driver(
      config.uri,
      neo4j.auth.basic(config.user, config.password),
      {
        connectionTimeout: 1200,
        connectionAcquisitionTimeout: 1200,
        maxTransactionRetryTime: 0,
      },
    );
  }

  async ping(): Promise<void> {
    await this.graph.executeQuery(
      'RETURN 1',
      {},
      { database: this.config.database, routing: neo4j.routing.READ },
    );
  }

  async onModuleDestroy(): Promise<void> {
    await this.graph.close();
  }
}
