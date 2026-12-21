import type { TranscriptTurnRow } from '../../persistence/types';
import type { ExtractionJob } from './extraction-job.type';

export interface ExtractionInput extends ExtractionJob {
  startedAt: string;
  timeZone: string;
  turns: readonly TranscriptTurnRow[];
  fingerprint: string;
}
