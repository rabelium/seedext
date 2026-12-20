import 'reflect-metadata';
import { Module, type BeforeApplicationShutdown } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { CqrsModule, MemoryTransport } from '@rabelium/cqrs';
import { RedisTransport } from '@rabelium/cqrs-redis';
import { LayerModule as ApplicationModule } from '@seedext/application';
import { LayerModule as DomainModule } from '@seedext/domain';
import { LayerModule as InfrastructureModule } from '@seedext/infrastructure';
import { startApi, LayerModule as ApiModule } from '@seedext/api';
import { serveWeb } from '@seedext/web';
import { bootstrapConfig } from './configuration.js';

async function main() {
  // The CQRS module takes a synchronous transport, so load .env first.
  const configModule = await ConfigModule.forRoot();
  const { http, redis } = bootstrapConfig();
  const transport = redis ? new RedisTransport(redis) : new MemoryTransport();

  let web: Awaited<ReturnType<typeof serveWeb>> | undefined;

  @Module({
    imports: [
      configModule,
      CqrsModule.forRoot({ transport, timeoutMs: 2500 }),
      ApiModule,
      ApplicationModule,
      DomainModule,
      InfrastructureModule,
    ],
  })
  class AppModule implements BeforeApplicationShutdown {
    async beforeApplicationShutdown() {
      await web?.close();
    }
  }

  const api = await startApi(AppModule);
  try {
    web = await serveWeb(http, await api.getUrl());
  } catch (error) {
    await api.close();
    throw error;
  }
}

main().catch((error) => {
  console.error(
    'Startup failed',
    error instanceof Error ? error.message : 'Unknown error',
  );
  process.exit(1);
});
