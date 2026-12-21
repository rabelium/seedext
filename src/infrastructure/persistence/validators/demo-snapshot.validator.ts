import { z } from 'zod';
import {
  extractionResultValidator,
  relationshipBatchValidator,
} from '../../extraction/validators';

export const demoSnapshotValidator = z.record(
  z.string(),
  z.strictObject({
    fingerprint: z.string().length(64),
    result: extractionResultValidator,
    links: z.array(
      relationshipBatchValidator.shape.links.element.extend({
        sourceMeetingId: z.string(),
        targetMeetingId: z.string(),
      }),
    ),
  }),
);
