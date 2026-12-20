import { z } from 'zod';
import { hostValidator } from './host.validator';
import { portValidator } from './port.validator';

export const serverValidator = z.object({
  CQRS_TRANSPORT: z.enum(['redis', 'memory']).default('redis'),
  HOST: hostValidator,
  PORT: portValidator.optional(),
  WEB_PORT: portValidator.default(3100),
});
