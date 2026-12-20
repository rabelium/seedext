import { registerAs } from '@nestjs/config';
import { redisValidator, serverValidator } from './validators/index.js';

export const bootstrapConfig = registerAs('bootstrap', () => {
  const server = serverValidator.parse(process.env);
  const http = { host: server.HOST, port: server.PORT ?? server.WEB_PORT };
  if (server.CQRS_TRANSPORT === 'memory') return { http };

  const redis = redisValidator.parse(process.env);
  return {
    http,
    redis: {
      namespace: redis.CQRS_NAMESPACE,
      client: {
        host: redis.REDIS_HOST,
        port: redis.REDIS_PORT,
        password: redis.REDIS_PASSWORD,
        connectTimeout: 3000,
        maxRetriesPerRequest: 1,
      },
    },
  };
});
