import type { Item } from '../../items';

export class Extraction {
  constructor(
    readonly status:
      'unconfigured' | 'queued' | 'processing' | 'completed' | 'failed',
    readonly items: readonly Item[],
  ) {
    if (status !== 'completed' && items.length)
      throw new Error('Only completed runs can expose candidates');
  }
}
