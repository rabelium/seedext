import { z } from 'zod';
import { deadlineValidator } from './deadline.validator';

export const itemFieldsValidator = z.strictObject({
  summary: z.string().trim().min(1).max(2000),
  deadline: deadlineValidator.nullable(),
  assignees: z
    .array(z.string().trim().min(1).max(150))
    .max(30)
    .refine((names) => new Set(names).size === names.length),
  review: z.enum(['pending', 'confirmed', 'dismissed']),
});
