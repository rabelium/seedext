import type { RelationshipInput } from './relationship-input.interface';

export interface RetrievedHistory {
  items: RelationshipInput['items'];
  combined: boolean;
}
