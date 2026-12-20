import { Injectable } from '@nestjs/common';
import { QueryHandler } from '@rabelium/cqrs';

@Injectable()
export class ApplicationHealthHandler {
  @QueryHandler('health.application.v1')
  ping() {
    return true;
  }
}
