import type { ViewerQuery } from '../../meetings';

export interface ExtractionRequest extends ViewerQuery {
  meetingId: string;
}
