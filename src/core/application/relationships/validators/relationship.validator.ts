import { z } from 'zod';
import { endpointValidator } from './endpoint.validator';

export const relationshipValidator = z.object({
  data: z.object({
    id: z.string(),
    kind: z.enum(['BLOCKS', 'RESULTS_FROM', 'SUPERSEDES', 'UPDATES']),
    source: endpointValidator.extend({
      itemId: endpointValidator.shape.itemId.nullable(),
      type: endpointValidator.shape.type.nullable(),
    }),
    target: endpointValidator,
    evidenceMeetingId: z.string(),
    evidence: z.array(z.int().positive()).min(1),
  }),
  dependency: z
    .enum(['waiting', 'satisfied', 'inactive', 'cancelled'])
    .nullable(),
  reason: z.string().nullable(),
  canAccept: z.boolean(),
  canDismiss: z.boolean(),
});
