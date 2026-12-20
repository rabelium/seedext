import { z } from 'zod';

export const persistenceValidator = z.object({
  POSTGRES_BOOTSTRAP: z.enum(['true', 'false']).default('false'),
  POSTGRES_HOST: z.string().trim().min(1),
  POSTGRES_PORT: z.coerce.number().int().min(1).max(65535).default(5432),
  POSTGRES_DB: z.string().trim().min(1),
  POSTGRES_USER: z.string().trim().min(1),
  POSTGRES_PASSWORD: z.string().min(1),
});
