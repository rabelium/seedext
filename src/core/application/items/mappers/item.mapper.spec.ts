import { itemMapper } from './item.mapper';
import { correctionValidator } from '../validators';

it('omits private context and management fields from a shared editor response', () => {
  const fields = {
    summary: 'Deliver report',
    assignees: [],
    deadline: null,
    review: 'confirmed',
  };
  const shared = {
    summary: fields.summary,
    review: fields.review,
    id: 'i',
    type: 'decision',
    version: 2,
    canEdit: true,
    canReview: false,
    canShare: false,
  };
  expect(
    itemMapper.parse({
      data: {
        ...fields,
        ...shared,
        work: null,
        evidence: null,
        reviewReason: 'private',
        meetingId: 'm-005',
        history: [{ actor: 'Owner', at: 'now', before: fields, after: fields }],
        recipients: [{ id: 'viewer', name: 'Recipient' }],
      },
    }),
  ).toStrictEqual(shared);
});

it.each([
  { version: 1 },
  { version: 1, condition: 'If approved' },
  { version: 1, timing: 'Friday' },
  { version: 1, deadline: '2026-02-29' },
  { version: 1, deadline: '2026-11-05T25:30' },
  { summary: 'No version' },
  { version: 1, summary: ' ' },
  { version: 1, assignees: ['A', ' A '] },
  { version: 1, summary: 'Valid', canReview: true },
  { version: 1, evidence: [1] },
])('rejects invalid corrections %o', (patch) => {
  expect(correctionValidator.safeParse(patch).success).toBe(false);
});

it('shows shared completion rights without exposing meeting-only dependencies or reports', () => {
  const work = {
    status: 'open',
    changedAt: null,
    canComplete: true,
    canCancel: false,
    blockers: [{ id: 'hidden', version: 1, summary: 'Private' }],
    proposal: { status: 'completed', summary: 'Private report' },
  };
  const shared = itemMapper.parse({
    data: {
      id: 'i',
      type: 'action',
      version: 1,
      summary: 'Send report',
      assignees: ['Alex'],
      deadline: null,
      review: 'confirmed',
      reviewReason: null,
      canEdit: true,
      canShare: true,
      canReview: false,
      work,
      evidence: null,
      history: null,
      recipients: [],
    },
  });
  expect(shared.work).toEqual({ ...work, blockers: [], proposal: null });
});
