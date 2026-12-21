import type { ActionWork } from './action-work.interface';
import type { ItemFields } from './item-fields.interface';

export interface ItemRecord extends ItemFields {
  id: string;
  type: 'action' | 'decision';
  work: ActionWork | null;
  version: number;
  canEdit: boolean;
  canReview: boolean;
  canShare: boolean;
  evidence: number[] | null;
  reviewReason: string | null;
  recipients: { id: string; name: string }[] | null;
  history:
    | {
        transition?: {
          from: ActionWork['status'];
          to: ActionWork['status'];
          override: boolean;
        };
        actor: string;
        at: string;
        before: ItemFields;
        after: ItemFields;
      }[]
    | null;
}
