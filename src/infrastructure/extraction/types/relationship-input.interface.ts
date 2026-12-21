import type { Item, Meeting } from '../../persistence/entities';
import type { ExtractionInput } from './extraction-input.interface';

export interface RelationshipInput {
  meeting: Pick<
    Meeting,
    'id' | 'title' | 'startedAt' | 'organizationId' | 'languages'
  >;
  turns: ExtractionInput['turns'];
  items: (Pick<
    Item,
    'id' | 'meetingId' | 'version' | 'type' | 'summary' | 'review'
  > & {
    title: string;
    startedAt: Date;
    evidence: number[];
    assignees: string[];
  })[];
}
