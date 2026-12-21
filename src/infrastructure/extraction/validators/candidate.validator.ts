import { z } from 'zod';

export const candidateValidator = z
  .strictObject({
    type: z.enum(['action', 'decision']),
    summary: z.string().trim().min(1).max(2000),
    assignees: z
      .array(z.string().trim().min(1).max(150))
      .max(30)
      .refine((names) => new Set(names).size === names.length),
    timing: z.string().trim().min(1).max(500).nullable(),
    condition: z.string().trim().min(1).max(1000).nullable(),
    reviewReason: z.string().trim().min(1).nullable(),
    evidence: z
      .array(z.int().positive())
      .min(1)
      .refine((positions) => new Set(positions).size === positions.length),
  })
  .refine((item) =>
    item.type === 'decision'
      ? item.assignees.length === 0
      : item.assignees.length > 0 || item.reviewReason !== null,
  );
