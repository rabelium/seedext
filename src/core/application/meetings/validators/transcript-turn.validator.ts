import { z } from 'zod';

export const transcriptTurnValidator = z
  .object({
    position: z.int().positive(),
    speaker: z.string(),
    startMs: z.int().nonnegative(),
    endMs: z.int().nonnegative(),
    text: z.string(),
  })
  .refine(({ startMs, endMs }) => endMs >= startMs, {
    path: ['endMs'],
    message: 'A transcript turn cannot end before it starts',
  });
