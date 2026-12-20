import { z } from 'zod';

export const userValidator = z.object({
  id: z.string(),
  organization_id: z.string(),
  name: z.string(),
  email: z.email(),
  title: z.string(),
  role: z.enum(['admin', 'member']),
});
