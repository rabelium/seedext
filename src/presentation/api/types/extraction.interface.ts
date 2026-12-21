import type { Item } from './item.interface';

export interface Extraction {
  status: 'unconfigured' | 'queued' | 'processing' | 'completed' | 'failed';
  relationshipStatus: Extraction['status'] | null;
  profile?: { overview: string; topics: string[]; entities: string[] };
  items: Item[];
}
