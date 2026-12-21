import { z } from 'zod';

export const itemChangeValidator = z.object({
  status: z.enum(['ok', 'blocked', 'invalid', 'missing', 'conflict']),
});
