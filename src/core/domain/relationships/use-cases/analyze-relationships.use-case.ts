import type { MeetingRequest } from '../../meetings';
import { RelationshipAnalysis } from '../models';
import type { RelationshipPort } from '../ports';

export class AnalyzeRelationshipsUseCase {
  constructor(private readonly port: RelationshipPort) {}

  async execute(
    input: MeetingRequest & { itemId: string },
  ): Promise<RelationshipAnalysis | null> {
    const links = await this.port.traverseRelationships(input);
    return links ? new RelationshipAnalysis(input.itemId, links) : null;
  }
}
