import type { MeetingRequest } from '../../meetings';
import type { RelationshipRecord } from '../models';
import type { ReviewRequest } from './review-request.interface';

export interface RelationshipPort {
  traverseRelationships(
    input: MeetingRequest & { itemId: string },
  ): Promise<RelationshipRecord[] | null>;
  listRelationships(
    input: MeetingRequest & { relationId?: string },
  ): Promise<RelationshipRecord[] | null>;
  reviewRelationship(input: ReviewRequest): Promise<boolean>;
}
