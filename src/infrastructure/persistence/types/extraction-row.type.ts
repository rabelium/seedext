import type { ExtractionRun } from '../entities';
import type { ItemRow } from './item-row.interface';

export type ExtractionRow = {
  status: ExtractionRun['status'] | 'unconfigured';
  relationshipStatus: ExtractionRun['status'] | 'unconfigured' | null;
  profile?: NonNullable<ExtractionRun['result']>['profile'];
  items: ItemRow[];
};
