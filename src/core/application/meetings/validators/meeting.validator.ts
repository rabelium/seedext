import { z } from 'zod';
import { organizationValidator, userValidator } from '../../directory';

export const meetingValidator = z.object({
  id: z.string().min(1),
  title: z.string(),
  organization: organizationValidator,
  owner: userValidator,
  startedAt: z.date(),
  durationMinutes: z.int().positive(),
  access: z.enum(['owner', 'participant', 'shared']),
});
