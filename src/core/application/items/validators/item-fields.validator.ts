import { z } from 'zod';

export const itemFieldsValidator = z.strictObject({
  summary: z.string().trim().min(1).max(2000),
  timing: z.string().trim().min(1).max(500).nullable(),
  condition: z.string().trim().min(1).max(1000).nullable(),
  assignees: z
    .array(z.string().trim().min(1).max(150))
    .max(30)
    .refine((names) => new Set(names).size === names.length),
  review: z.enum(['pending', 'confirmed', 'dismissed']),
});
