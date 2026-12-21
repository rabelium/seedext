import { z } from 'zod';
import { workStatusValidator } from './work-status.validator';

export const actionWorkValidator = z.object({
  status: workStatusValidator,
  changedAt: z.iso.datetime({ offset: true }).nullable(),
  canComplete: z.boolean(),
  canCancel: z.boolean(),
  blockers: z.array(
    z.object({
      id: z.string().min(1),
      version: z.int().positive(),
      summary: z.string(),
    }),
  ),
  proposal: z
    .object({
      status: workStatusValidator.exclude(['open']),
      summary: z.string(),
    })
    .nullable(),
});
