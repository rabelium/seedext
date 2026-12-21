import type { MeetingRecord } from './meeting-record.interface';
import type { MeetingRequest } from './meeting-request.interface';
import type { TranscriptTurnRecord } from './transcript-turn-record.interface';
import type { ViewerQuery } from './viewer-query.interface';

export interface MeetingQueries {
  listMeetings(input: ViewerQuery): Promise<MeetingRecord[] | null>;
  getTranscript(input: MeetingRequest): Promise<TranscriptTurnRecord[] | null>;
}
