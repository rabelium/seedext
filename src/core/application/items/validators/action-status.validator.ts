import { z } from 'zod';
import { workStatusValidator } from './work-status.validator';

export const actionStatusValidator = z
  .strictObject({
    version: z.int().positive(),
    status: workStatusValidator,
    override: z
      .array(
        z.strictObject({ id: z.string().min(1), version: z.int().positive() }),
      )
      .default([]),
  })
  .refine(({ status, override }) => !override.length || status === 'completed');
