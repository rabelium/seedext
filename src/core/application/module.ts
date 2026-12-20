import { Injectable, Module } from '@nestjs/common';
import { QueryHandler } from '@rabelium/cqrs';

@Injectable()
class ApplicationHealth {
  @QueryHandler('health.application.v1')
  ping() {
    return true;
  }
}

@Module({ providers: [ApplicationHealth] })
export class LayerModule {}
