import { z } from 'zod';

export const organizationValidator = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
});
