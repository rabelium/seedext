import { expect, it } from 'vitest';
import { ItemDraftHelper } from './item-draft.helper';
import type { ItemFields } from '../components/items';

const original: ItemFields = {
  summary: 'Send the proposal',
  timing: 'Friday',
  condition: null,
  assignees: ['Théo Marchand'],
  review: 'confirmed',
};

it('only sends editable fields that changed, including cleared values', () => {
  const draft = {
    ...original,
    timing: '  ',
    condition: ' Once approved ',
    version: 3,
    canReview: true,
  };
  expect(
    ItemDraftHelper.changes(original, ItemDraftHelper.fields(draft)),
  ).toEqual({
    timing: null,
    condition: 'Once approved',
  });
});

it('treats equivalent names and whitespace as unchanged', () => {
  const draft = {
    ...original,
    summary: ' Send the proposal ',
    assignees: [...original.assignees],
  };
  expect(
    ItemDraftHelper.changes(original, ItemDraftHelper.fields(draft)),
  ).toEqual({});
});

it('keeps unsaved corrections without overwriting unrelated concurrent changes', () => {
  const edits = ItemDraftHelper.changes(original, {
    ...original,
    timing: 'Monday',
  });
  const latest = {
    ...original,
    summary: 'Send revised proposal',
    assignees: ['Sophie Garnier'],
  };
  const merged = { ...ItemDraftHelper.fields(latest), ...edits };
  expect(merged).toEqual({ ...latest, timing: 'Monday' });
  expect(ItemDraftHelper.changes(latest, merged)).toEqual({ timing: 'Monday' });
});

it.each([
  null,
  'Avant la visite de Tours.',
  '21 octobre 2026.',
  '2026-02-30T09:30',
])(
  'keeps timing %s out of the picker without changing the stored value',
  (timing) => {
    const item = { ...original, timing, condition: 'If approved' };
    expect(ItemDraftHelper.deadline(timing)).toBe('');
    expect(
      ItemDraftHelper.changes(
        item,
        ItemDraftHelper.fields({ ...item, summary: 'Updated' }),
      ),
    ).toEqual({ summary: 'Updated' });
  },
);

it('round-trips an action deadline at local minute precision and allows clearing it', () => {
  const timing = '2026-10-25T02:30';
  const action = { ...original, timing };
  expect(ItemDraftHelper.deadline(timing)).toBe(timing);
  expect(ItemDraftHelper.label('action', 'timing')).toBe('Deadline');
  expect(ItemDraftHelper.display('action', 'timing', timing)).toBe(
    '2026-10-25 · 02:30',
  );
  expect(ItemDraftHelper.changes(action, { ...action, timing: null })).toEqual({
    timing: null,
  });
  expect(ItemDraftHelper.display('decision', 'timing', timing)).toBe(timing);
});
