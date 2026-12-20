import { z } from 'zod';

export const organizationValidator = z.object({
  id: z.string(),
  name: z.string(),
  sector: z.string(),
});
