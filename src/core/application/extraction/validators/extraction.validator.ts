import { z } from 'zod';
import { itemMapper } from '../../items';

const status = z.enum([
  'unconfigured',
  'queued',
  'processing',
  'completed',
  'failed',
]);
export const extractionValidator = z.object({
  status,
  relationshipStatus: status.nullable(),
  items: z.array(itemMapper),
});
