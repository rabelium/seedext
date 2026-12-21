import { Relationship } from '@seedext/domain';
import { relationshipsMapper } from './relationships.mapper';

it('exposes an observation and its evidence without internal review fields', () => {
  const source = {
    meetingId: 'later',
    title: 'Follow-up',
    startedAt: '2026-10-19T10:00:00Z',
    itemId: null,
    type: null,
    summary: 'Halfway through the recording.',
  };
  const target = {
    meetingId: 'earlier',
    title: 'Workshop',
    startedAt: '2026-10-08T10:00:00Z',
    itemId: 'report',
    type: 'action',
    summary: 'Write the report.',
  } as const;
  const observation = new Relationship({
    id: 'update',
    kind: 'UPDATES',
    source,
    target,
    evidenceMeetingId: 'later',
    evidence: [15, 16],
    owner: true,
    suggested: false,
    sourceStatus: null,
    targetStatus: 'open',
    pending: false,
    reason: null,
  });

  expect(relationshipsMapper.parse([observation])).toStrictEqual([
    {
      id: 'update',
      kind: 'UPDATES',
      source,
      target,
      evidenceMeetingId: 'later',
      evidence: [15, 16],
      reason: null,
      dependency: null,
      canAccept: false,
      canDismiss: false,
    },
  ]);
});
