import { Injectable } from '@nestjs/common';
import { QueryHandler } from '@rabelium/cqrs';
import { GraphService } from './graph.service.js';
import { PersistenceService } from './persistence/index.js';

@Injectable()
export class InfrastructureHealthHandler {
  constructor(
    private readonly persistence: PersistenceService,
    private readonly graph: GraphService,
  ) {}

  @QueryHandler('health.infrastructure.v1')
  async ping() {
    await Promise.all([this.persistence.ping(), this.graph.ping()]);
    return true;
  }
}
