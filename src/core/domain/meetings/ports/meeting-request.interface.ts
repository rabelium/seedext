import type { ViewerQuery } from './viewer-query.interface';

export interface MeetingRequest extends ViewerQuery {
  meetingId: string;
}
