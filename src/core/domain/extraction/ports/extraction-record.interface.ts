import type { ItemRecord } from '../../items';
import type { Extraction } from '../models';

export interface ExtractionRecord {
  status: Extraction['status'];
  relationshipStatus: Extraction['relationshipStatus'];
  items: ItemRecord[];
}
