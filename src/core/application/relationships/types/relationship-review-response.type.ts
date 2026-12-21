import type { z } from 'zod';
import type { relationshipReviewMapper } from '../mappers';

export type RelationshipReviewResponse = z.infer<
  typeof relationshipReviewMapper
>;
