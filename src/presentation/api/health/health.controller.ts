import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { EventBus } from '@rabelium/cqrs';
import { healthChecks, type HealthChecks } from './health-checks.type.js';

@Controller('health')
export class HealthController {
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
