import { Injectable } from '@nestjs/common';
import { QueryHandler } from '@rabelium/cqrs';

@Injectable()
export class DomainHealthHandler {
  @QueryHandler('health.domain.v1')
  ping() {
    return true;
  }
}
