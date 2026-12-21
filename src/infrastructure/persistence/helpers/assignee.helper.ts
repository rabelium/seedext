import type { User } from '../entities';
import type { ItemAccess, ItemFields } from '../types';

export class AssigneeHelper {
  static resolve(
    candidates: Pick<User, 'id' | 'name'>[],
    item: Pick<ItemAccess, 'assigneeIds' | 'canReview' | 'fields'>,
    review: ItemFields['review'],
  ): string[] {
    // Only the owner can authorize new names or confirm pending assignments.
    const confirming =
      item.fields.review !== 'confirmed' && review === 'confirmed';
    const trusted = candidates.filter(
      ({ id, name }) =>
        item.assigneeIds.includes(id) ||
        (item.canReview &&
          (confirming || !item.fields.assignees.includes(name))),
    );
    const unique = new Map<string, string | null>();
    for (const { id, name } of trusted) {
      unique.set(name, unique.has(name) ? null : id);
    }
    return [...unique.values()].filter((id) => id !== null);
  }
}
