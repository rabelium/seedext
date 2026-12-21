import type { ActionWork } from '../../persistence';
import type { Item, ItemRelation } from '../../persistence/entities';

export interface RelationshipRow {
  id: string;
  kind: ItemRelation['kind'];
  source: {
    meetingId: string;
    title: string;
    startedAt: string;
    itemId: string | null;
    type: Item['type'] | null;
    summary: string;
  };
  target: {
    meetingId: string;
    title: string;
    startedAt: string;
    itemId: string;
    type: Item['type'];
    summary: string;
  };
  evidenceMeetingId: string;
  evidence: number[];
  reason: string | null;
  sourceStatus: ActionWork['status'] | null;
  targetStatus: ActionWork['status'] | null;
  pending: boolean;
  suggested: boolean;
  owner: boolean;
}
