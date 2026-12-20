import { z } from 'zod';

export const transcriptTurnValidator = z.object({
  speaker: z.string(),
  start: z.number().nonnegative(),
  end: z.number().nonnegative(),
  text: z.string(),
});
