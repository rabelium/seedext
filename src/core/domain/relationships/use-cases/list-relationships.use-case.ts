import type { MeetingRequest } from '../../meetings';
import { Relationship } from '../models';
import type { RelationshipPort } from '../ports';

export class ListRelationshipsUseCase {
  constructor(private readonly port: RelationshipPort) {}

  async execute(input: MeetingRequest): Promise<Relationship[] | null> {
    const links = await this.port.listRelationships(input);
    return links?.map((link) => new Relationship(link)) ?? null;
  }
}
