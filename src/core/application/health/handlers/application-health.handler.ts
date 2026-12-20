import { Injectable } from '@nestjs/common';
import { QueryHandler } from '@rabelium/cqrs';
import { DomainHealthUseCase } from '@seedext/domain';

@Injectable()
export class ApplicationHealthHandler {
  constructor(private readonly checkHealth: DomainHealthUseCase) {}

  @QueryHandler('health.application.v1')
  ping(): Promise<boolean> {
    return this.checkHealth.execute();
  }
}
