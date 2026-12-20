import type { ViewerQuery } from './viewer-query.interface';

export interface TranscriptQuery extends ViewerQuery {
  meetingId: string;
}
