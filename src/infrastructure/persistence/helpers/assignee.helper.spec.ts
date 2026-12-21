import type { ItemFields } from '../types';
import { AssigneeHelper } from './assignee.helper';

const fields: ItemFields = {
  summary: 'Follow up',
  deadline: null,
  assignees: ['Alex'],
  review: 'confirmed',
};
const item = { fields, assigneeIds: ['a'], canReview: true };
const alex = { id: 'a', name: 'Alex' };
const sam = { id: 'b', name: 'Sam' };

it('preserves trusted IDs without granting rights to names added by a shared editor', () => {
  expect(
    AssigneeHelper.resolve(
      [alex, sam],
      { ...item, canReview: false },
      'confirmed',
    ),
  ).toEqual(['a']);
  expect(AssigneeHelper.resolve([alex, sam], item, 'confirmed')).toEqual([
    'a',
    'b',
  ]);
});

it('does not trust an existing name until the owner confirms the pending item', () => {
  const pending = {
    ...item,
    fields: { ...fields, review: 'pending' as const },
    assigneeIds: [],
  };
  expect(AssigneeHelper.resolve([alex], pending, 'pending')).toEqual([]);
  expect(AssigneeHelper.resolve([alex], pending, 'confirmed')).toEqual(['a']);
});

it('leaves ambiguous new names unassigned and drops removed assignees', () => {
  expect(
    AssigneeHelper.resolve([sam, { id: 'c', name: 'Sam' }], item, 'confirmed'),
  ).toEqual([]);
});
