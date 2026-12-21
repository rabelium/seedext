import type { Item, ItemFields } from '../components/items';

export class ItemDraftHelper {
  private static readonly labels: Record<keyof ItemFields, string> = {
    summary: 'Summary',
    timing: 'Timing',
    condition: 'Condition',
    assignees: 'Assignees',
    review: 'Review status',
  };

  // Extracted timing can be prose. Only exact local deadlines belong in the picker.
  static deadline(timing: string | null): string {
    if (!timing || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(timing)) return '';
    const date = new Date(timing + 'Z');
    return Number.isFinite(date.getTime()) &&
      date.toISOString().slice(0, 16) === timing
      ? timing
      : '';
  }

  static label(type: Item['type'], key: keyof ItemFields): string {
    return type === 'action' && key === 'timing'
      ? 'Deadline'
      : this.labels[key];
  }

  static display(
    type: Item['type'],
    key: keyof ItemFields,
    value: ItemFields[keyof ItemFields],
  ): string {
    if (
      type === 'action' &&
      key === 'timing' &&
      typeof value === 'string' &&
      this.deadline(value)
    ) {
      return value.replace('T', ' · ');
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
    timing,
    condition,
    assignees,
    review,
  }: ItemFields): ItemFields {
    return {
      summary: summary.trim(),
      timing: timing?.trim() || null,
      condition: condition?.trim() || null,
      assignees,
      review,
    };
  }
}
