import {
  type Type,
  Controller,
  Get,
  Module,
  ServiceUnavailableException,
} from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import {
  FastifyAdapter,
  type NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { EventBus, type Message } from '@rabelium/cqrs';

const healthChecks = [
  'health.application.v1',
  'health.domain.v1',
  'health.infrastructure.v1',
] as const;
type HealthChecks = Record<(typeof healthChecks)[number], Message<void, true>>;

@Controller('health')
class HealthController {
  constructor(private readonly bus: EventBus<HealthChecks>) {}

  @Get('live')
  live() {
    return { status: 'ok' };
  }

  @Get('ready')
  async ready() {
    try {
      await Promise.all(
        healthChecks.map((route) =>
          this.bus.execute(route, undefined, { timeoutMs: 1500 }),
        ),
      );
      return { status: 'ready' };
    } catch {
      throw new ServiceUnavailableException('A dependency is unavailable');
    }
  }
}

@Module({ controllers: [HealthController] })
export class LayerModule {}

export async function startApi(root: Type): Promise<NestFastifyApplication> {
  const app = await NestFactory.create<NestFastifyApplication>(
    root,
    new FastifyAdapter({ bodyLimit: 16384 }),
    { abortOnError: false },
  );
  app.enableShutdownHooks();
  // The Start gateway is the only public listener.
  await app.listen(0, '127.0.0.1');
  return app;
}
