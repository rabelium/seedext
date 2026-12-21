import type { Item } from './item.interface';

export interface Extraction {
  status: 'queued' | 'processing' | 'completed' | 'failed';
  simulated: boolean;
  items: Item[];
}
