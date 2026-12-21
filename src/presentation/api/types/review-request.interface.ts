import type { MeetingRequest } from './meeting-request.interface';

export interface ReviewRequest extends MeetingRequest {
  relationId: string;
  accept: boolean;
}
