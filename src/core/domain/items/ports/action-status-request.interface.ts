import type { ActionWork } from '../models';
import type { ItemRequest } from './item-request.interface';

export interface ActionStatusRequest extends ItemRequest {
  version: number;
  status: ActionWork['status'];
  override: { id: string; version: number }[];
}
