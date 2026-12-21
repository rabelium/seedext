import { z } from 'zod';
import { candidateValidator } from './candidate.validator';

export const extractionResultValidator = z.strictObject({
  items: z.array(candidateValidator),
  inputTokens: z.int().nonnegative(),
  outputTokens: z.int().nonnegative(),
});
