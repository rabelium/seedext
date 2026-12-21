import type { Item } from '@/components/items';

export type Extraction = {
  status: 'unconfigured' | 'queued' | 'processing' | 'completed' | 'failed';
  items: Item[];
};
