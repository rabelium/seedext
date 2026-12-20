import {
  Module,
  type BeforeApplicationShutdown,
  type DynamicModule,
} from '@nestjs/common';
import { CqrsModule, MemoryTransport } from '@rabelium/cqrs';
import { RedisTransport } from '@rabelium/cqrs-redis';
import { ApiModule } from '@seedext/api';
import { ApplicationModule } from '@seedext/application';
import { DomainModule } from '@seedext/domain';
import { InfrastructureModule } from '@seedext/infrastructure';
import type { serveWeb } from '@seedext/web';
import { InfrastructureQueryAdapter } from './adapters';
import type { bootstrapConfig } from './bootstrap.config';

@Module({
  imports: [
    ApiModule,
    ApplicationModule.register(
      DomainModule.register(InfrastructureQueryAdapter),
    ),
    InfrastructureModule,
  ],
})
export class AppModule implements BeforeApplicationShutdown {
  web?: Awaited<ReturnType<typeof serveWeb>>;

  static register(
    configModule: DynamicModule,
    redis: ReturnType<typeof bootstrapConfig>['redis'],
  ): DynamicModule {
    const transport = redis ? new RedisTransport(redis) : new MemoryTransport();
    return {
      module: AppModule,
      imports: [
        configModule,
        CqrsModule.forRoot({ transport, timeoutMs: 2500 }),
      ],
    };
  }

  async beforeApplicationShutdown(): Promise<void> {
    await this.web?.close();
  }
}
