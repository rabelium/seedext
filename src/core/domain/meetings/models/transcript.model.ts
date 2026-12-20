import type { TranscriptTurn } from './transcript-turn.model';

export class Transcript {
  constructor(
    readonly meetingId: string,
    readonly turns: readonly TranscriptTurn[],
  ) {
    for (let i = 1; i < turns.length; i++) {
      if (turns[i].position <= turns[i - 1].position) {
        throw new Error('Transcript turns must be in meeting order');
      }
    }
  }
}
