import type { RelationshipInput } from './relationship-input.interface';

export interface RelationshipContext {
  payload: string;
  positions: Set<number>;
  items: RelationshipInput['items'];
  meeting: RelationshipInput['meeting'];
}
