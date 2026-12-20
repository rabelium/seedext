import { Transcript, TranscriptTurn } from '../models';
import type { MeetingQueries } from '../ports';

export class GetTranscriptUseCase {
  constructor(private readonly queries: MeetingQueries) {}

  async execute(
    organizationId: string,
    userId: string,
    meetingId: string,
  ): Promise<Transcript | null> {
    const rows = await this.queries.getTranscript({
      organizationId,
      userId,
      meetingId,
    });
    if (rows === null) return null;
    return new Transcript(
      meetingId,
      rows.map(
        (turn) =>
          new TranscriptTurn(
            turn.position,
            turn.speaker,
            turn.startMs,
            turn.endMs,
            turn.text,
          ),
      ),
    );
  }
}
