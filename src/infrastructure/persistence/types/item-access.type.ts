import type { ItemRow } from './item-row.interface';

export type ItemAccess = Pick<
  ItemRow,
  'version' | 'review' | 'canEdit' | 'canReview' | 'canShare'
>;
