import { z } from 'zod';

const port = z.coerce.number().int().min(1).max(65535);
const host = z.string().trim().min(1).default('127.0.0.1');
const serverSchema = z.object({
  CQRS_TRANSPORT: z.enum(['redis', 'memory']).default('redis'),
  HOST: host,
  PORT: port.optional(),
  WEB_PORT: port.default(3100),
});
const redisSchema = z.object({
  REDIS_HOST: host,
  REDIS_PORT: port.default(6379),
  REDIS_PASSWORD: z.string().min(1),
  CQRS_NAMESPACE: z
    .string()
    .regex(/^[a-zA-Z0-9_-]{1,48}$/)
    .default('seedext_v1'),
});

export function bootstrapConfig(env = process.env) {
  const server = serverSchema.parse(env);
  const http = { host: server.HOST, port: server.PORT ?? server.WEB_PORT };
  if (server.CQRS_TRANSPORT === 'memory') return { http };

  const redis = redisSchema.parse(env);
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
}
