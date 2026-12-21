import { z } from 'zod';
import { itemMapper } from '../../items';

export const extractionValidator = z.object({
  status: z.enum([
    'unconfigured',
    'queued',
    'processing',
    'completed',
    'failed',
  ]),
  items: z.array(itemMapper),
});
