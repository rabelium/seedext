import { registerAs } from '@nestjs/config';
import { extractionValidator } from './validators';

export default registerAs('extraction', () => {
  const env = extractionValidator.parse(process.env);
  return {
    failOnce: env.SIMULATED_FAILURE_MEETING_ID,
    fixtures: new URL('../../fixtures/', import.meta.url),
  };
});
