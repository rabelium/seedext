import { z } from 'zod';
import { itemMapper } from '../../items';

export const extractionValidator = z.object({
  status: z.enum(['queued', 'processing', 'completed', 'failed']),
  provider: z.string().nullable(),
  items: z.array(itemMapper),
});
