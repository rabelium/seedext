import { z } from 'zod';

export const extractionValidator = z.object({
  EXTRACTION_PROVIDER: z.enum(['demo', 'openai', 'codex']).default('openai'),
  OPENAI_API_KEY: z.string().trim().default(''),
  OPENAI_MODEL: z.string().trim().min(1).max(128).default('gpt-4.1-mini'),
  OPENAI_BASE_URL: z
    .url({ protocol: /^https?$/ })
    .default('https://api.openai.com/v1'),
});
