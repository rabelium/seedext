import { z } from 'zod';

export const codexValidator = z.object({
  EXTRACTION_PROVIDER: z.literal('codex'),
  POSTGRES_HOST: z.enum(['localhost', '127.0.0.1', '::1']),
  CODEX_MODEL: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/)
    .optional(),
  HOME: z.string().min(1),
  PATH: z.string().min(1),
  TMPDIR: z.string().optional(),
  USER: z.string().optional(),
  CODEX_HOME: z.string().optional(),
});
