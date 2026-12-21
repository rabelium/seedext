import type { TranscriptTurnRow } from '../../persistence/types';

export interface ExtractionInput {
  participants: readonly string[];
  language: string;
  startedAt: string;
  timeZone: string;
  turns: readonly TranscriptTurnRow[];
}
