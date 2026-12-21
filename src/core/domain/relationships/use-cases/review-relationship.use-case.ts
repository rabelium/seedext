import { Relationship, RelationshipReview } from '../models';
import type { RelationshipPort, ReviewRequest } from '../ports';

export class ReviewRelationshipUseCase {
  constructor(private readonly port: RelationshipPort) {}

  async execute(input: ReviewRequest): Promise<RelationshipReview> {
    const { accept, ...target } = input;
    const records = await this.port.listRelationships(target);
    const record = records?.find(
      (row) =>
        row.id === input.relationId && row.source.meetingId === input.meetingId,
    );
    if (!record) return new RelationshipReview(false);
    const link = new Relationship(record);
    const allowed = accept ? link.canAccept : link.canDismiss;
    return new RelationshipReview(
      allowed && (await this.port.reviewRelationship(input)),
    );
  }
}
