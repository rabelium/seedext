import type { TranscriptTurnRow } from '../../persistence/types';
import type { ExtractionJob } from './extraction-job.type';

export interface ExtractionInput extends ExtractionJob {
  turns: readonly TranscriptTurnRow[];
  fingerprint: string;
}
