import { z } from 'zod';
import { itemFieldsValidator } from './item-fields.validator';

export const correctionValidator = itemFieldsValidator
  .partial()
  .extend({ version: z.int().positive() })
  .refine((value) => Object.keys(value).length > 1);
