import { z } from 'zod';
import { userValidator } from '../../directory';
import { itemFieldsValidator } from './item-fields.validator';

export const itemValidator = z.object({
  data: z.object({
    ...itemFieldsValidator.shape,
    id: z.string().min(1),
    type: z.enum(['decision', 'action']),
    version: z.int().positive(),
    canEdit: z.boolean(),
    canShare: z.boolean(),
    canReview: z.boolean(),
    reviewReason: z.string().nullable(),
    evidence: z.array(z.int().positive()).min(1).nullable(),
    history: z
      .array(
        z.object({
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
