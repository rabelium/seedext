import type { Item } from '@/components/items';

export type Extraction = {
  status: 'queued' | 'processing' | 'completed' | 'failed';
  simulated: boolean;
  items: Item[];
};
