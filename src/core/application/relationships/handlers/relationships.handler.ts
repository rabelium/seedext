import { Injectable } from '@nestjs/common';
import { QueryHandler, CommandHandler } from '@rabelium/cqrs';
import {
  AnalyzeRelationshipsUseCase,
  ListRelationshipsUseCase,
  ReviewRelationshipUseCase,
  type MeetingRequest,
  type ReviewRequest,
} from '@seedext/domain';
import {
  relationshipAnalysisMapper,
  relationshipsMapper,
  relationshipReviewMapper,
} from '../mappers';
import type {
  RelationshipAnalysisResponse,
  RelationshipsResponse,
  RelationshipReviewResponse,
} from '../types';

@Injectable()
export class RelationshipsHandler {
  constructor(
    private readonly analyzeLinks: AnalyzeRelationshipsUseCase,
    private readonly listLinks: ListRelationshipsUseCase,
    private readonly reviewLink: ReviewRelationshipUseCase,
  ) {}

  @QueryHandler('relationships.analyze.v1')
  async analyze(
    input: MeetingRequest & { itemId: string },
  ): Promise<RelationshipAnalysisResponse> {
    return relationshipAnalysisMapper.parse(
      await this.analyzeLinks.execute(input),
    );
  }

  @QueryHandler('relationships.list.v1')
  async list(input: MeetingRequest): Promise<RelationshipsResponse> {
    return relationshipsMapper.parse(await this.listLinks.execute(input));
  }

  @CommandHandler('relationships.review.v1')
  async review(input: ReviewRequest): Promise<RelationshipReviewResponse> {
    return relationshipReviewMapper.parse(await this.reviewLink.execute(input));
  }
}
