import type { ItemRequest } from './item-request.interface';

export interface ShareRequest extends ItemRequest {
  recipientId: string;
  grant: boolean;
}
