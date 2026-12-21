import type { RetrievedHistory } from './retrieved-history.interface';
import type { TranscriptTurnRow } from '../../persistence/types';

export interface ExtractionInput {
  title?: string;
  history?: RetrievedHistory;
  participants: readonly string[];
  language: string;
  startedAt: string;
  timeZone: string;
  turns: readonly TranscriptTurnRow[];
}
