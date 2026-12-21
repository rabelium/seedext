import { Inject, Injectable, type OnModuleDestroy } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import neo4j, { type Driver } from 'neo4j-driver';
import { RelationshipQuery } from './queries';
import type { GraphSnapshot, RetrievalEdge } from './types';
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

  // The graph is small enough to replace our projection atomically. No titles,
  // user grants, summaries or transcript text leave the relational store.
  async project(snapshot: GraphSnapshot): Promise<void> {
    const session = this.graph.session({ database: this.config.database });
    try {
      await session.executeWrite(async (tx) => {
        await tx.run('MATCH (n:SeedextProjection) DETACH DELETE n');
        await tx.run(
          `
          CREATE (:SeedextProjection:Snapshot {version:$version})
          WITH 1 AS ready UNWIND $meetings AS m
          CREATE (:SeedextProjection:Meeting {id:m.id,meetingId:m.id,organizationId:m.organizationId})`,
          { version: snapshot.version, meetings: snapshot.meetings },
        );
        await tx.run(
          `
          UNWIND $items AS i
          MATCH (m:SeedextProjection:Meeting {id:i.meetingId})
          CREATE (m)-[:PRODUCED]->(:SeedextProjection:Item:$(i.label) {id:i.id,meetingId:i.meetingId,
            organizationId:m.organizationId,version:i.version,status:i.status,evidence:i.evidence})`,
          { items: snapshot.items },
        );
        await tx.run(
          `
          UNWIND $links AS link
          MATCH (s:SeedextProjection {id:coalesce(link.sourceId,link.meetingId)})
          MATCH (t:SeedextProjection:Item {id:link.targetId})
          WHERE s.organizationId=t.organizationId
          CREATE (s)-[:$(link.kind) {id:link.id,evidence:link.evidence,evidenceMeetingId:link.evidenceMeetingId}]->(t)`,
          { links: snapshot.links },
        );
      });
    } finally {
      await session.close();
    }
  }

  async neighbors(
    ids: string[],
    version: number,
  ): Promise<RetrievalEdge[] | null> {
    const result = await this.graph.executeQuery(
      RelationshipQuery.neighbors,
      { ids, version },
      {
        database: this.config.database,
        routing: neo4j.routing.READ,
        transactionConfig: { timeout: 1000 },
      },
    );
    return result.records[0]?.get('edges') ?? null;
  }

  async relationships(
    meetingId: string,
    allowed: string[],
    version: number,
    itemId?: string,
  ): Promise<string[] | null> {
    const result = await this.graph.executeQuery(
      itemId ? RelationshipQuery.traversal : RelationshipQuery.adjacent,
      { meetingId, allowed, version, itemId: itemId ?? null },
      {
        database: this.config.database,
        routing: neo4j.routing.READ,
        transactionConfig: { timeout: 1000 },
      },
    );
    return result.records[0]?.get('ids') ?? null;
  }

  async onModuleDestroy(): Promise<void> {
    await this.graph.close();
  }
}
