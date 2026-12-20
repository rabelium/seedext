import { bootstrapConfig } from './bootstrap.config.js';

beforeEach(() => {
  for (const key of [
    'CQRS_TRANSPORT',
    'CQRS_NAMESPACE',
    'HOST',
    'PORT',
    'WEB_PORT',
    'REDIS_HOST',
    'REDIS_PORT',
    'REDIS_PASSWORD',
  ]) {
    vi.stubEnv(key, undefined);
  }
});

afterEach(() => vi.unstubAllEnvs());

it('defaults to Redis and local ports', () => {
  vi.stubEnv('REDIS_PASSWORD', 'test');
  const config = bootstrapConfig();
  expect(config.http).toEqual({ host: '127.0.0.1', port: 3100 });
  expect(config.redis).toMatchObject({
    namespace: 'seedext_v1',
    client: { host: '127.0.0.1', port: 6379 },
  });
});

it('uses the container port and skips Redis validation in memory mode', () => {
  vi.stubEnv('CQRS_TRANSPORT', 'memory');
  vi.stubEnv('HOST', '0.0.0.0');
  vi.stubEnv('PORT', '3000');
  vi.stubEnv('REDIS_PORT', 'unused');
  const config = bootstrapConfig();
  expect(config.http).toEqual({ host: '0.0.0.0', port: 3000 });
  expect(config.redis).toBeUndefined();
});
