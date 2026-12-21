import type { ActionWork } from './action-work.interface';
import type { ItemRow } from './item-row.interface';

export type ItemAccess = Pick<
  ItemRow,
  'version' | 'review' | 'canEdit' | 'canReview' | 'canShare'
> &
  Pick<ActionWork, 'canComplete' | 'canCancel'> & {
    status: ActionWork['status'] | null;
  };
