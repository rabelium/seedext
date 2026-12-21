import type { Item } from './item.interface';

export interface Extraction {
  status: 'unconfigured' | 'queued' | 'processing' | 'completed' | 'failed';
  items: Item[];
}
