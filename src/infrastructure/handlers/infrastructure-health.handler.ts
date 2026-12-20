import { Injectable } from '@nestjs/common';
import { QueryHandler } from '@rabelium/cqrs';
import { GraphService } from '../graph';
import { PersistenceService } from '../persistence';

@Injectable()
export class InfrastructureHealthHandler {
  constructor(
    private readonly persistence: PersistenceService,
    private readonly graph: GraphService,
  ) {}

  @QueryHandler('health.infrastructure.v1')
  async ping(): Promise<boolean> {
    await Promise.all([this.persistence.ping(), this.graph.ping()]);
    return true;
  }
}
