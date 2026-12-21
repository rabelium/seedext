import { z } from 'zod';
import { meetingProfileValidator } from './meeting-profile.validator';
import { candidateValidator } from './candidate.validator';

export const extractionResultValidator = z.strictObject({
  profile: meetingProfileValidator.optional(),
  items: z.array(candidateValidator),
  inputTokens: z.int().nonnegative(),
  outputTokens: z.int().nonnegative(),
});
