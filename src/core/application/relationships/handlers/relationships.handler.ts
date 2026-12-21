import { Injectable } from '@nestjs/common';
import { QueryHandler, CommandHandler } from '@rabelium/cqrs';
import {
  ListRelationshipsUseCase,
  ReviewRelationshipUseCase,
  type MeetingRequest,
  type ReviewRequest,
} from '@seedext/domain';
import { relationshipsMapper, relationshipReviewMapper } from '../mappers';
import type {
  RelationshipsResponse,
  RelationshipReviewResponse,
} from '../types';

@Injectable()
export class RelationshipsHandler {
  constructor(
    private readonly listLinks: ListRelationshipsUseCase,
    private readonly reviewLink: ReviewRelationshipUseCase,
  ) {}

  @QueryHandler('relationships.list.v1')
  async list(input: MeetingRequest): Promise<RelationshipsResponse> {
    return relationshipsMapper.parse(await this.listLinks.execute(input));
  }

  @CommandHandler('relationships.review.v1')
  async review(input: ReviewRequest): Promise<RelationshipReviewResponse> {
    return relationshipReviewMapper.parse(await this.reviewLink.execute(input));
  }
}
