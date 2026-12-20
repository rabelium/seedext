import { z } from 'zod';

export const userValidator = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  organizationId: z.string().min(1),
});
