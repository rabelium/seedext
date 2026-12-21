import type { ItemFields } from './item-fields.interface';
import type { Action, Item, Meeting } from '../entities';
import type { ActionWork } from './action-work.interface';
import type { ItemRow } from './item-row.interface';

export type ItemAccess = Pick<Item, 'type' | 'version'> &
  Pick<Action, 'assigneeIds'> & {
    fields: ItemFields;
    workStatus: Action['workStatus'] | null;
  } & Pick<Meeting, 'ownerId'> &
  Pick<ItemRow, 'canEdit' | 'canReview' | 'canShare'> &
  Pick<ActionWork, 'canComplete' | 'canCancel'>;
