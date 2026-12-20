import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { EventBus, type Message } from '@rabelium/cqrs';

@Controller('health')
export class HealthController {
  constructor(
    private readonly bus: EventBus<{
      'health.application.v1': Message<void, boolean>;
    }>,
  ) {}

  @Get('live')
  live(): { status: 'ok' } {
    return { status: 'ok' };
  }

  @Get('ready')
  async ready(): Promise<{ status: 'ready' }> {
    const ready = await this.bus
      .execute('health.application.v1', undefined, { timeoutMs: 1500 })
      .catch(() => false);
    if (!ready)
      throw new ServiceUnavailableException('A dependency is unavailable');
    return { status: 'ready' };
  }
}
