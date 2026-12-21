import { registerAs } from '@nestjs/config';
import { extractionValidator } from './validators';

export default registerAs('extraction', () => {
  const env = extractionValidator.parse(process.env);
  return {
    provider: env.EXTRACTION_PROVIDER,
    apiKey: env.OPENAI_API_KEY,
    model: env.OPENAI_MODEL,
    endpoint: env.OPENAI_BASE_URL.replace(/\/+$/, '') + '/responses',
  };
});
