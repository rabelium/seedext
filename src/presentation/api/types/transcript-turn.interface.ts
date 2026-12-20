export interface TranscriptTurn {
  position: number;
  speaker: string;
  startMs: number;
  endMs: number;
  text: string;
}
