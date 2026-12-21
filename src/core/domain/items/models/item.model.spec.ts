import { Item } from './item.model';
import type { ItemRecord } from './item-record.interface';

const action: ItemRecord = {
  id: 'item',
  type: 'action',
  work: {
    status: 'open',
    changedAt: null,
    canComplete: true,
    canCancel: true,
    blockers: [],
    proposal: null,
  },
  version: 1,
  canEdit: true,
  canReview: true,
  canShare: true,
  summary: 'Send plan',
  assignees: ['Théo'],
  condition: null,
  timing: null,
  evidence: [7, 8],
  review: 'confirmed',
  reviewReason: null,
  history: [],
  recipients: [],
};

it('requires a replacement or review when removing the final assignee', () => {
  const item = new Item(action);
  expect(item.correction({ assignees: [] })).toBeNull();
  expect(item.correction({ assignees: [], review: 'pending' })).toMatchObject({
    review: 'pending',
    assignees: [],
  });
  expect(
    item.correction({ assignees: ['Claire'], timing: 'Wednesday' }),
  ).toEqual({
    summary: 'Send plan',
    assignees: ['Claire'],
    condition: null,
    timing: 'Wednesday',
    review: 'confirmed',
  });
});

it('allows a shared editor to correct a pending item without confirming or dismissing it', () => {
  const item = new Item({ ...action, review: 'pending', canReview: false });
  expect(item.correction({ timing: 'Friday' })).toMatchObject({
    review: 'pending',
    timing: 'Friday',
  });
  expect(item.correction({ review: 'confirmed' })).toBeNull();
  expect(item.correction({ review: 'dismissed' })).toBeNull();
});

it('keeps decisions independent of action assignments', () => {
  const item = new Item({ ...action, type: 'decision', assignees: [] });
  expect(item.correction({ assignees: ['Théo'] })).toBeNull();
  expect(item.correction({ review: 'dismissed' })).toMatchObject({
    review: 'dismissed',
  });
});
