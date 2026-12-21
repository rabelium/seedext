import type { Item } from '@/components/items';

export type Extraction = {
  status: 'unconfigured' | 'queued' | 'processing' | 'completed' | 'failed';
  relationshipStatus: Extraction['status'] | null;
  profile?: { overview: string; topics: string[]; entities: string[] };
  items: Item[];
};
