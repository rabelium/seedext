import type { MeetingRequest } from '../../meetings';

export interface ReviewRequest extends MeetingRequest {
  relationId: string;
  accept: boolean;
}
