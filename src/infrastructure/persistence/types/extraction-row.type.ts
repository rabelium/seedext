import type { ExtractionRun } from '../entities';
import type { ItemRow } from './item-row.interface';

export type ExtractionRow = Pick<ExtractionRun, 'status' | 'provider'> & {
  items: ItemRow[];
};
