import { z } from 'zod';
import { actionWorkValidator } from './action-work.validator';
import { workStatusValidator } from './work-status.validator';
import { userValidator } from '../../directory';
import { itemFieldsValidator } from './item-fields.validator';

export const itemValidator = z.object({
  data: z.object({
    ...itemFieldsValidator.shape,
    id: z.string().min(1),
    type: z.enum(['decision', 'action']),
    work: actionWorkValidator.nullable(),
    version: z.int().positive(),
    canEdit: z.boolean(),
    canShare: z.boolean(),
    canReview: z.boolean(),
    reviewReason: z.string().nullable(),
    evidence: z.array(z.int().positive()).min(1).nullable(),
    history: z
      .array(
        z.object({
          transition: z
            .object({
              from: workStatusValidator,
              to: workStatusValidator,
              override: z.boolean(),
            })
            .optional(),
          actor: z.string(),
          at: z.string(),
          before: itemFieldsValidator,
          after: itemFieldsValidator,
        }),
      )
      .nullable(),
    recipients: z
      .array(userValidator.pick({ id: true, name: true }))
      .nullable(),
  }),
});
