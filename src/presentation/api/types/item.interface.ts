import type { ActionWork } from './action-work.interface';
import type { ItemFields } from './item-fields.interface';

export interface Item extends ItemFields {
  id: string;
  type: 'action' | 'decision';
  work?: ActionWork;
  version: number;
  canEdit: boolean;
  canReview: boolean;
  canShare: boolean;
  evidence?: number[];
  reviewReason?: string | null;
  recipients?: { id: string; name: string }[];
  history?: {
    transition?: {
      from: ActionWork['status'];
      to: ActionWork['status'];
      override: boolean;
    };
    actor: string;
    at: string;
    before: ItemFields;
    after: ItemFields;
  }[];
}
