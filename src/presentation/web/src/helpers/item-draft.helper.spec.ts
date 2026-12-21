import { expect, it } from 'vitest';
import { ItemDraftHelper } from './item-draft.helper';
import type { ItemFields } from '../components/items';

const original: ItemFields = {
  summary: 'Send the proposal',
  deadline: '2026-10-23T23:59',
  assignees: ['Théo Marchand'],
  review: 'confirmed',
};

it('only sends editable fields that changed, including cleared values', () => {
  const draft = {
    ...original,
    deadline: null,
    version: 3,
    canReview: true,
  };
  expect(
    ItemDraftHelper.changes(original, ItemDraftHelper.fields(draft)),
  ).toEqual({
    deadline: null,
  });
});

it('treats equivalent names and whitespace as unchanged', () => {
  const draft = {
    ...original,
    summary: ' Send the proposal ',
    assignees: [...original.assignees!],
  };
  expect(
    ItemDraftHelper.changes(original, ItemDraftHelper.fields(draft)),
  ).toEqual({});
});

it('keeps unsaved corrections without overwriting unrelated concurrent changes', () => {
  const edits = ItemDraftHelper.changes(original, {
    ...original,
    deadline: '2026-10-26T14:30',
  });
  const latest = {
    ...original,
    summary: 'Send revised proposal',
    assignees: ['Sophie Garnier'],
  };
  const merged = { ...ItemDraftHelper.fields(latest), ...edits };
  expect(merged).toEqual({ ...latest, deadline: '2026-10-26T14:30' });
  expect(ItemDraftHelper.changes(latest, merged)).toEqual({
    deadline: '2026-10-26T14:30',
  });
});

it('shows a deadline at Paris minute precision and allows clearing it', () => {
  expect(ItemDraftHelper.label('deadline')).toBe('Deadline');
  expect(ItemDraftHelper.display('deadline', '2026-10-26T14:30')).toBe(
    '2026-10-26 · 14:30 (Paris)',
  );
  expect(
    ItemDraftHelper.changes(original, { ...original, deadline: null }),
  ).toEqual({ deadline: null });
});

it('does not add action fields when editing a decision', () => {
  const decision = {
    summary: 'Ship in November',
    review: 'confirmed' as const,
  };
  expect(ItemDraftHelper.fields(decision)).toStrictEqual(decision);
});
