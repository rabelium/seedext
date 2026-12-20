import { z } from 'zod';
import { hostValidator } from './host.validator.js';
import { portValidator } from './port.validator.js';

export const redisValidator = z.object({
  REDIS_HOST: hostValidator,
  REDIS_PORT: portValidator.default(6379),
  REDIS_PASSWORD: z.string().min(1),
  CQRS_NAMESPACE: z
    .string()
    .regex(/^[a-zA-Z0-9_-]{1,48}$/)
    .default('seedext_v1'),
});
