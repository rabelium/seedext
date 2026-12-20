import { Injectable, Module } from '@nestjs/common';
import { QueryHandler } from '@rabelium/cqrs';

@Injectable()
class DomainHealth {
  @QueryHandler('health.domain.v1')
  ping() {
    return true;
  }
}

@Module({ providers: [DomainHealth] })
export class LayerModule {}
