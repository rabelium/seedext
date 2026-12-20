export class TranscriptTurn {
  constructor(
    readonly position: number,
    readonly speaker: string,
    readonly startMs: number,
    readonly endMs: number,
    readonly text: string,
  ) {
    if (position < 1 || startMs < 0 || endMs < startMs) {
      throw new Error('Invalid transcript turn');
    }
  }
}
