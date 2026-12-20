import { Test } from '@nestjs/testing';
import { CqrsModule, EventBus } from '@rabelium/cqrs';
import { LayerModule as ApplicationModule } from '@seedext/application';
import { LayerModule as DomainModule } from '@seedext/domain';

it('registers the core health checks and closes the bus on shutdown', async () => {
  const app = await Test.createTestingModule({
    imports: [CqrsModule.forRoot(), ApplicationModule, DomainModule],
  }).compile();
  const bus = app.get(EventBus);
  try {
    await app.init();
    await expect(bus.execute('health.application.v1')).resolves.toBe(true);
    await expect(bus.execute('health.domain.v1')).resolves.toBe(true);
  } finally {
    await app.close();
  }
  await expect(bus.execute('health.domain.v1')).rejects.toMatchObject({
    code: 'NOT_READY',
  });
});
