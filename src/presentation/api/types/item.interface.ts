import type { ItemFields } from './item-fields.interface';

export interface Item extends ItemFields {
  id: string;
  type: 'action' | 'decision';
  version: number;
  canEdit: boolean;
  canReview: boolean;
  canShare: boolean;
  evidence?: number[];
  reviewReason?: string | null;
  recipients?: { id: string; name: string }[];
  history?: {
    actor: string;
    at: string;
    before: ItemFields;
    after: ItemFields;
  }[];
}
