import { z } from 'zod';

export const extractionValidator = z.object({
  SIMULATED_FAILURE_MEETING_ID: z.string().trim().default(''),
});
