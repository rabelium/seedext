import { z } from 'zod';
import { deadlineValidator } from './deadline.validator';

const common = {
  summary: z.string().trim().min(1).max(2000),
  reviewReason: z.string().trim().min(1).nullable(),
  evidence: z
    .array(z.int().positive())
    .min(1)
    .refine((positions) => new Set(positions).size === positions.length),
};

export const candidateValidator = z.discriminatedUnion('type', [
  z
    .strictObject({
      ...common,
      type: z.literal('action'),
      assignees: z
        .array(z.string().trim().min(1).max(150))
        .max(30)
        .refine((names) => new Set(names).size === names.length),
      deadline: deadlineValidator.nullable(),
    })
    .refine((item) => item.assignees.length > 0 || item.reviewReason !== null),
  z.strictObject({ ...common, type: z.literal('decision') }),
]);
