import type { ItemRecord } from './item-record.interface';
import type { ItemFields } from './item-fields.interface';

export class Item {
  constructor(readonly data: ItemRecord) {}

  correction(patch: Partial<ItemFields>): ItemFields | null {
    const current = this.data;
    const { summary, assignees, timing, condition, review } = {
      ...current,
      ...patch,
    };
    if (review !== current.review && !current.canReview) return null;
    if (current.type === 'decision' && assignees.length) return null;
    if (
      current.type === 'action' &&
      review === 'confirmed' &&
      !assignees.length
    )
      return null;
    return { summary, assignees, timing, condition, review };
  }
}
