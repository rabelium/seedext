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
  deadline: null,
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
    item.correction({ assignees: ['Claire'], deadline: '2026-10-21T23:59' }),
  ).toEqual({
    summary: 'Send plan',
    assignees: ['Claire'],
    deadline: '2026-10-21T23:59',
    review: 'confirmed',
  });
});

it('allows a shared editor to correct a pending item without confirming or dismissing it', () => {
  const item = new Item({ ...action, review: 'pending', canReview: false });
  expect(item.correction({ deadline: '2026-10-23T23:59' })).toMatchObject({
    review: 'pending',
    deadline: '2026-10-23T23:59',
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

it('rejects action-only fields on decisions, even when clearing a value', () => {
  const decision = new Item({
    ...action,
    type: 'decision',
    work: null,
    assignees: [],
  });
  expect(decision.correction({ deadline: '2026-10-20T13:40' })).toBeNull();
  expect(decision.correction({ deadline: null })).toBeNull();
  expect(decision.correction({ assignees: [] })).toBeNull();
});
