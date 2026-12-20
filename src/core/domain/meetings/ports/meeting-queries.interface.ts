import type { MeetingRecord } from './meeting-record.interface';
import type { TranscriptQuery } from './transcript-query.interface';
import type { TranscriptTurnRecord } from './transcript-turn-record.interface';
import type { ViewerQuery } from './viewer-query.interface';

export interface MeetingQueries {
  listMeetings(input: ViewerQuery): Promise<MeetingRecord[] | null>;
  getTranscript(input: TranscriptQuery): Promise<TranscriptTurnRecord[] | null>;
}
