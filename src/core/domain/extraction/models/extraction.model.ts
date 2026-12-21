import type { Item } from '../../items';

export class Extraction {
  constructor(
    readonly status: 'queued' | 'processing' | 'completed' | 'failed',
    readonly provider: string | null,
    readonly items: readonly Item[],
  ) {
    if (status !== 'completed' && items.length)
      throw new Error('Only completed runs can expose candidates');
  }
}
