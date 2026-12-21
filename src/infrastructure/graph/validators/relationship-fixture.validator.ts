import { z } from 'zod';

export const relationshipFixtureValidator = z.array(
  z.object({
    kind: z.enum(['BLOCKS', 'RESULTS_FROM', 'SUPERSEDES', 'UPDATES']),
    meeting: z.string(),
    source: z.int().positive().nullable(),
    targetMeeting: z.string(),
    target: z.int().positive(),
    evidence: z.array(z.int().positive()).min(1),
    proposal: z.enum(['completed', 'cancelled']).optional(),
    observation: z.string().min(1).optional(),
    reason: z.string().min(1).optional(),
  }),
);
