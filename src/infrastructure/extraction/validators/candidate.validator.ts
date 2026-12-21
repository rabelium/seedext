import { z } from 'zod';
import { deadlineValidator } from './deadline.validator';

// PostgreSQL JSON cannot persist NULs or unpaired UTF-16 surrogates.
const text = z
  .string()
  .trim()
  .min(1)
  .refine((value) => !value.includes('\0') && !/\p{Surrogate}/u.test(value));

const common = {
  summary: text.max(2000),
  reviewReason: text.max(1000).nullable(),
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
        .array(text.max(150))
        .max(30)
        .refine((names) => new Set(names).size === names.length),
      deadline: deadlineValidator.nullable(),
    })
    .refine((item) => item.assignees.length > 0 || item.reviewReason !== null),
  z.strictObject({ ...common, type: z.literal('decision') }),
]);
