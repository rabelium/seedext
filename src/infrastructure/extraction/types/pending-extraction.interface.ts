import type { Meeting } from '../../persistence/entities';
import type { ExtractionInput } from './extraction-input.interface';
import type { ExtractionResult } from './extraction-result.type';
import type { RelationshipBatch } from './relationship-batch.type';

export interface PendingExtraction {
  meeting: Meeting;
  input: Required<ExtractionInput>;
  result: ExtractionResult;
  relationships?: RelationshipBatch;
}
