import type { z } from 'zod';
import type { relationshipBatchValidator } from '../validators';

export type RelationshipBatch = z.infer<typeof relationshipBatchValidator>;
