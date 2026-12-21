import { z } from 'zod';
import { endpointValidator } from './endpoint.validator';

export const relationshipAnalysisValidator = z.object({
  paths: z.array(
    z.object({
      kind: z.enum([
        'prerequisite',
        'dependent',
        'earlier',
        'later',
        'outcome',
      ]),
      steps: z.array(endpointValidator).min(1),
    }),
  ),
});
