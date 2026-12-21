import type { ItemFields } from './item-fields.interface';

export interface ItemRecord extends ItemFields {
  id: string;
  type: 'action' | 'decision';
  version: number;
  canEdit: boolean;
  canReview: boolean;
  canShare: boolean;
  evidence: number[] | null;
  reviewReason: string | null;
  recipients: { id: string; name: string }[] | null;
  history:
    | { actor: string; at: string; before: ItemFields; after: ItemFields }[]
    | null;
}
