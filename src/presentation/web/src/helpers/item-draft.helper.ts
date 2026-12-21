import type { ItemFields } from '../components/items';

export class ItemDraftHelper {
  private static readonly labels: Record<keyof ItemFields, string> = {
    summary: 'Summary',
    deadline: 'Deadline',
    assignees: 'Assignees',
    review: 'Review status',
  };

  static label(key: keyof ItemFields): string {
    return this.labels[key];
  }

  static display(
    key: keyof ItemFields,
    value: ItemFields[keyof ItemFields],
  ): string {
    if (key === 'deadline' && typeof value === 'string') {
      return value.replace('T', ' · ') + ' (Paris)';
    }
    return String(value ?? '') || 'None';
  }

  static changes(before: ItemFields, after: ItemFields): Partial<ItemFields> {
    const keys = Object.keys(this.labels) as (keyof ItemFields)[];
    return Object.fromEntries(
      keys
        .filter(
          (key) => JSON.stringify(before[key]) !== JSON.stringify(after[key]),
        )
        .map((key) => [key, after[key]]),
    );
  }

  static fields({
    summary,
    deadline,
    assignees,
    review,
  }: ItemFields): ItemFields {
    return {
      summary: summary.trim(),
      review,
      ...(assignees && { assignees, deadline }),
    };
  }
}
