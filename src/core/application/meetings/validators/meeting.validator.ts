import { z } from 'zod';
import { organizationValidator, userValidator } from '../../directory';

export const meetingValidator = z.object({
  id: z.string().min(1),
  title: z.string(),
  organization: organizationValidator,
  owner: userValidator,
  startedAt: z.date(),
  durationMinutes: z.int().positive(),
  actionCount: z.int().nonnegative(),
  decisionCount: z.int().nonnegative(),
  isExtracting: z.boolean(),
  access: z.enum(['owner', 'participant', 'shared']),
});
