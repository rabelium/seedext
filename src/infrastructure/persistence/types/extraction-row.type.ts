import type { ExtractionRun } from '../entities';
import type { ItemRow } from './item-row.interface';

export type ExtractionRow = {
  status: ExtractionRun['status'] | 'unconfigured';
  items: ItemRow[];
};
