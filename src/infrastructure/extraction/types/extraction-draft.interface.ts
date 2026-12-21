import type { ExtractionResult } from './extraction-result.type';
import type { RelationshipBatch } from './relationship-batch.type';

export interface ExtractionDraft {
  items: ExtractionResult['items'];
  profile?: ExtractionResult['profile'];
  relationships?: RelationshipBatch;
}
