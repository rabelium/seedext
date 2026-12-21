import type { ActionStatusRequest } from './action-status-request.interface';
import type { ViewerQuery } from '../../meetings';
import type { ItemFields, ItemRecord, ItemChange } from '../models';
import type { ItemRequest } from './item-request.interface';
import type { ShareRequest } from './share-request.interface';

export interface ItemPort {
  listSharedItems(input: ViewerQuery): Promise<ItemRecord[]>;
  getItem(input: ItemRequest): Promise<ItemRecord | null>;
  changeActionStatus(input: ActionStatusRequest): Promise<ItemChange['status']>;
  correctItem(
    input: ItemRequest & { version: number; fields: ItemFields },
  ): Promise<ItemChange['status']>;
  shareItem(input: ShareRequest): Promise<ItemChange['status']>;
}
