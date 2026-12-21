import { z } from 'zod';

export const itemChangeValidator = z.object({
  status: z.enum(['ok', 'invalid', 'missing', 'conflict']),
});
