import type { ActionWork, ItemRecord } from '../models';
import type { ActionStatusRequest, ItemPort } from '../ports';
import { ChangeActionStatusUseCase } from './change-action-status.use-case';

const first = { id: 'a', version: 1 };
const second = { id: 'b', version: 3 };
const work: ActionWork = {
  status: 'open',
  changedAt: null,
  canComplete: true,
  canCancel: false,
  blockers: [
    { ...first, summary: 'Confirm dates' },
    { ...second, summary: 'Approve budget' },
  ],
  proposal: null,
};
const action: ItemRecord = {
  id: 'c',
  version: 2,
  type: 'action',
  summary: 'Book venue',
  assignees: ['Alex'],
  timing: null,
  condition: null,
  review: 'confirmed',
  reviewReason: null,
  evidence: [1],
  canEdit: false,
  canReview: false,
  canShare: true,
  recipients: [],
  history: null,
  work,
};
const input: ActionStatusRequest = {
  organizationId: 'org',
  userId: 'alex',
  itemId: action.id,
  version: action.version,
  status: 'completed',
  override: [],
};
const port = {
  getItem: vi.fn<ItemPort['getItem']>(),
  correctItem: vi.fn(),
  shareItem: vi.fn(),
  listSharedItems: vi.fn(),
  changeActionStatus: vi.fn<ItemPort['changeActionStatus']>(),
};
const change = new ChangeActionStatusUseCase(port);

beforeEach(() => {
  vi.clearAllMocks();
  port.getItem.mockResolvedValue(action);
  port.changeActionStatus.mockResolvedValue('ok');
});

it.each([
  { override: [], status: 'blocked' },
  { override: [first], status: 'conflict' },
  { override: [second, second], status: 'conflict' },
  { override: [first, { ...second, version: 2 }], status: 'conflict' },
  {
    override: [first, second, { id: 'unknown', version: 1 }],
    status: 'conflict',
  },
])(
  'requires the current set of prerequisites for an override %o',
  async ({ override, status }) => {
    expect((await change.execute({ ...input, override })).status).toBe(status);
    expect(port.changeActionStatus).not.toHaveBeenCalled();
  },
);

it('applies the acknowledged prerequisites in one change, regardless of order', async () => {
  const request = { ...input, override: [second, first] };
  expect((await change.execute(request)).status).toBe('ok');
  expect(port.changeActionStatus).toHaveBeenCalledExactlyOnceWith({
    ...input,
    override: [first, second],
  });
});

it.each(['pending', 'dismissed'] as const)(
  'leaves %s actions unchanged',
  async (review) => {
    port.getItem.mockResolvedValue({ ...action, review });
    expect((await change.execute(input)).status).toBe('missing');
    expect(port.changeActionStatus).not.toHaveBeenCalled();
  },
);

it('requires reopening a completed action before cancellation and skips duplicate completion', async () => {
  port.getItem.mockResolvedValue({
    ...action,
    work: { ...work, status: 'completed', canCancel: true, blockers: [] },
  });
  expect((await change.execute(input)).status).toBe('ok');
  expect((await change.execute({ ...input, status: 'cancelled' })).status).toBe(
    'invalid',
  );
  expect(port.changeActionStatus).not.toHaveBeenCalled();
});

it('does not let an assignee restore a cancelled action', async () => {
  port.getItem.mockResolvedValue({
    ...action,
    work: { ...work, status: 'cancelled', blockers: [] },
  });
  expect((await change.execute({ ...input, status: 'open' })).status).toBe(
    'missing',
  );
  expect(port.changeActionStatus).not.toHaveBeenCalled();
});
