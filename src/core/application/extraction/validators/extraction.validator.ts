import { z } from 'zod';
import { meetingProfileValidator } from './meeting-profile.validator';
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
  profile: meetingProfileValidator.optional(),
  items: z.array(itemMapper),
});
