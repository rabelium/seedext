import type { TranscriptTurn } from '../entities';

export type TranscriptTurnRow = Pick<
  TranscriptTurn,
  'position' | 'speaker' | 'startMs' | 'endMs' | 'text'
>;
