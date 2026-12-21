import type { ExtractionRecord } from '../ports';
import { Item } from '../../items';

export class Extraction {
  static from(row: ExtractionRecord | null): Extraction | null {
    return row
      ? new Extraction(
          row.status,
          row.items.map((item) => new Item(item)),
          row.relationshipStatus,
          row.profile,
        )
      : null;
  }

  constructor(
    readonly status:
      'unconfigured' | 'queued' | 'processing' | 'completed' | 'failed',
    readonly items: readonly Item[],
    readonly relationshipStatus: Extraction['status'] | null,
    readonly profile?: ExtractionRecord['profile'],
  ) {
    if (status !== 'completed' && (items.length || profile))
      throw new Error('Only completed runs can expose candidates');
  }
}
