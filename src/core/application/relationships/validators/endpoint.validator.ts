import { z } from 'zod';

export const endpointValidator = z.object({
  meetingId: z.string(),
  title: z.string(),
  startedAt: z.iso.datetime({ offset: true }),
  itemId: z.string(),
  type: z.enum(['action', 'decision']),
  summary: z.string(),
});
