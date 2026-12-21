import type { Item } from './item.interface';

export interface Extraction {
  status: 'unconfigured' | 'queued' | 'processing' | 'completed' | 'failed';
  relationshipStatus: Extraction['status'] | null;
  items: Item[];
}
