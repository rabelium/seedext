export interface TranscriptTurnRecord {
  position: number;
  speaker: string;
  startMs: number;
  endMs: number;
  text: string;
}
