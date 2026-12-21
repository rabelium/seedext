import { z } from 'zod';

const text = z
  .string()
  .trim()
  .min(1)
  .max(500)
  .refine((value) => !value.includes('\0') && !/\p{Surrogate}/u.test(value));

export const relationshipBatchValidator = z.strictObject({
  links: z
    .array(
      z.strictObject({
        kind: z.enum(['BLOCKS', 'RESULTS_FROM', 'SUPERSEDES', 'UPDATES']),
        source: z.int().positive().nullable(),
        target: z.int().positive(),
        evidence: z.array(z.int().positive()).min(1).max(16),
        reason: text.nullable(),
        observation: text.nullable(),
        proposal: z.enum(['completed', 'cancelled']).nullable(),
      }),
    )
    .max(64),
});
