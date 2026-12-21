import { z } from 'zod';

export const meetingProfileValidator = z.object({
  overview: z.string().min(1).max(500),
  topics: z.array(z.string().max(100)).max(5),
  entities: z.array(z.string().max(100)).max(8),
});
