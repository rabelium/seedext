import { z } from 'zod';

export const externalParticipantValidator = z.object({
  name: z.string(),
  company: z.string(),
  title: z.string(),
});
