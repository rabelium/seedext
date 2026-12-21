import type { RelationshipRecord } from './relationship-record.interface';
import { RelationshipAnalysis } from './relationship-analysis.model';

const item = {
  meetingId: 'm',
  title: 'Planning',
  startedAt: '2026-10-12T10:00:00Z',
  type: 'action',
  summary: 'Plan visit',
} as const;
const dependency: RelationshipRecord = {
  id: 'ab',
  kind: 'BLOCKS',
  source: { ...item, itemId: 'a' },
  target: { ...item, itemId: 'b' },
  evidenceMeetingId: 'm',
  evidence: [1],
  reason: null,
  owner: false,
  pending: false,
  suggested: false,
  sourceStatus: 'open',
  targetStatus: 'open',
};

it('shows each affected action once along a shortest chain, without following a sibling branch backwards', () => {
  const links: RelationshipRecord[] = [
    'ab',
    'ac',
    'bd',
    'cd',
    'de',
    'ae',
    'xb',
    'ea',
  ].map((id) => ({
    ...dependency,
    id,
    source: { ...item, itemId: id[0] },
    target: { ...item, itemId: id[1] },
  }));
  const { paths } = new RelationshipAnalysis('a', links);
  const affected = paths.filter((p) => p.kind === 'dependent');
  expect(affected.map((p) => p.steps.map((s) => s.itemId).join(''))).toEqual([
    'b',
    'c',
    'e',
    'bd',
  ]);
  expect(paths.some((p) => p.steps.some((s) => s.itemId === 'x'))).toBe(false);
});

it.each([
  { pending: true },
  { suggested: true },
  { targetStatus: 'completed' as const },
  { targetStatus: 'cancelled' as const },
])('stops traversal at an inactive dependency %o', (change) => {
  const links = [
    { ...dependency, ...change },
    {
      ...dependency,
      id: 'bc',
      source: dependency.target,
      target: { ...item, itemId: 'c' },
    },
  ];
  expect(new RelationshipAnalysis('a', links).paths).toEqual([]);
});

it('keeps an earlier decision’s open work and excludes closed work and sibling replacements', () => {
  const current = { ...item, itemId: 'current', type: 'decision' as const };
  const old = { ...current, itemId: 'old' };
  const previous: RelationshipRecord = {
    ...dependency,
    kind: 'SUPERSEDES',
    source: current,
    target: old,
    sourceStatus: null,
    targetStatus: null,
  };
  const outcome: RelationshipRecord = {
    ...dependency,
    kind: 'RESULTS_FROM',
    target: old,
    targetStatus: null,
  };
  const { paths } = new RelationshipAnalysis('current', [
    previous,
    { ...previous, id: 'other', source: { ...current, itemId: 'other' } },
    outcome,
    {
      ...outcome,
      id: 'closed',
      source: dependency.target,
      sourceStatus: 'completed',
    },
  ]);
  expect(paths).toEqual([
    { kind: 'earlier', steps: [old] },
    { kind: 'outcome', steps: [old, dependency.source] },
  ]);
});
