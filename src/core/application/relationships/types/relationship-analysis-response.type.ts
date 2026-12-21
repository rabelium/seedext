import type { z } from 'zod';
import type { relationshipAnalysisMapper } from '../mappers';

export type RelationshipAnalysisResponse = z.infer<
  typeof relationshipAnalysisMapper
>;
