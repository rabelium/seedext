import { bootstrapConfig } from './configuration.js';

it('defaults to Redis and local ports', () => {
  const config = bootstrapConfig({ REDIS_PASSWORD: 'test' });
  expect(config.http).toEqual({ host: '127.0.0.1', port: 3100 });
  expect(config.redis).toMatchObject({
    namespace: 'seedext_v1',
    client: { host: '127.0.0.1', port: 6379 },
  });
});

it('uses the container port and skips Redis validation in memory mode', () => {
  const config = bootstrapConfig({
    CQRS_TRANSPORT: 'memory',
    HOST: '0.0.0.0',
    PORT: '3000',
    WEB_PORT: '3100',
    REDIS_PORT: 'unused',
  });
  expect(config.http).toEqual({ host: '0.0.0.0', port: 3000 });
  expect(config.redis).toBeUndefined();
});
