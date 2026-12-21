import type { RelationshipBatch, RelationshipInput } from '../types';
import { relationshipBatchValidator } from '../validators';
import { RelationshipContextHelper } from './relationship-context.helper';
import { RelationshipHelper } from './relationship.helper';

const meeting = {
  id: 'current-id',
  ownerId: 'owner-id',
  organizationId: 'org-id',
  title: 'Review',
  languages: ['en'],
  startedAt: new Date('2026-10-12'),
};
const earlier = {
  meetingId: 'past-id',
  title: 'Planning',
  startedAt: new Date('2026-10-05'),
};
const base = {
  meetingId: meeting.id,
  title: meeting.title,
  startedAt: meeting.startedAt,
  version: 1,
  assignees: [],
  evidence: [4],
  review: 'confirmed' as const,
};
const input: RelationshipInput = {
  meeting,
  turns: [
    {
      position: 4,
      speaker: 'Cam',
      text: 'Send one report after the audit.',
      startMs: 0,
      endMs: 10,
    },
  ],
  items: [
    { ...base, id: 'a', type: 'action', summary: 'Send report.' },
    { ...base, id: 'b', type: 'decision', summary: 'One report.' },
    { ...base, ...earlier, id: 'c', type: 'action', summary: 'Audit.' },
    { ...base, ...earlier, id: 'd', type: 'decision', summary: 'Two reports.' },
  ],
};
const link: RelationshipBatch['links'][number] = {
  kind: 'BLOCKS',
  source: 3,
  target: 1,
  evidence: [4],
  reason: null,
  proposal: null,
  observation: null,
};
const prepared = RelationshipContextHelper.prepare(input);
it('uses local references and keeps a cross-meeting prerequisite separate from the meeting that supplied evidence', () => {
  const payload = JSON.parse(prepared.payload);
  expect(prepared.payload).not.toContain('-id');
  expect(payload.history[0].items[0]).toEqual([3, 'action', 'Audit.', []]);
  const links = RelationshipHelper.resolve(prepared, {
    links: [
      link,
      link,
      { ...link, kind: 'SUPERSEDES', source: 2, target: 4 },
      { ...link, kind: 'RESULTS_FROM', source: 1, target: 2 },
    ],
  });
  expect(links).toMatchObject([
    {
      kind: 'BLOCKS',
      sourceId: 'c',
      targetId: 'a',
      sourceMeetingId: 'past-id',
      detectedIn: meeting.id,
      evidence: [4],
    },
    { kind: 'SUPERSEDES', sourceId: 'b', targetId: 'd' },
    { kind: 'RESULTS_FROM', sourceId: 'a', targetId: 'b' },
  ]);
});
it('keeps observations on an earlier action when a meeting produced no new items', () => {
  const progress = { ...input, items: input.items.slice(2) };
  const context = RelationshipContextHelper.prepare(progress);
  expect(context.positions.has(4)).toBe(true);
  expect(
    RelationshipHelper.resolve(context, {
      links: [
        {
          ...link,
          kind: 'UPDATES',
          source: null,
          target: 1,
          observation: 'Audit finished',
          proposal: 'completed',
        },
      ],
    }),
  ).toMatchObject([
    { sourceId: null, targetId: 'c', proposedStatus: 'completed' },
  ]);
});
it('never silently activates uncertain relationships when duplicates overlap', () => {
  const pending = {
    ...prepared,
    items: prepared.items.map((item) => ({
      ...item,
      review: 'pending' as const,
    })),
  };
  expect(
    RelationshipHelper.resolve(pending, { links: [link] })[0].reason,
  ).toBeTruthy();
  expect(
    RelationshipHelper.resolve(prepared, {
      links: [{ ...link, reason: 'Check order' }, link],
    })[0].reason,
  ).toBe('Check order');
});
it.each([
  { target: 3 },
  { target: 99 },
  { source: 0 },
  { source: null },
  { target: 2 },
  { evidence: [3] },
  { proposal: 'completed' as const },
  { kind: 'UPDATES' as const, source: null, target: 1, observation: 'Done' },
  { kind: 'SUPERSEDES' as const, source: 4, target: 2 },
  { kind: 'RESULTS_FROM' as const, source: 3, target: 4 },
])(
  'refuses invalid types, directions, endpoint or evidence references %#',
  (patch) => {
    expect(() =>
      RelationshipHelper.resolve(prepared, {
        links: [{ ...link, ...patch }],
      }),
    ).toThrow();
  },
);
it('isolates bad citations and conflicting observations without dropping valid independent links', () => {
  const update = {
    ...link,
    kind: 'UPDATES' as const,
    source: null,
    target: 3,
    observation: 'Done',
  };
  const result = RelationshipHelper.resolve(prepared, {
    links: [
      update,
      { ...link, evidence: [99] },
      link,
      { ...update, observation: 'Still pending' },
      update,
    ],
  });
  expect(result).toHaveLength(1);
  expect(result[0].kind).toBe('BLOCKS');
});

it('rejects instructions to change work or grants and invalid text', () => {
  for (const patch of [
    { status: 'completed' },
    { grant: 'reader' },
    { reason: '\u0000' },
    { evidence: [] },
    { target: 'c' },
  ])
    expect(
      relationshipBatchValidator.safeParse({ links: [{ ...link, ...patch }] })
        .success,
    ).toBe(false);
});
it('keeps nearby evidence, excluding faraway turns in long transcripts', () => {
  const transcript = {
    ...input,
    turns: Array.from({ length: 400 }, (_, i) => ({
      ...input.turns[0],
      position: i + 1,
      text: 'word '.repeat(30),
    })),
  };
  const batch = RelationshipContextHelper.prepare(transcript);
  expect([...batch.positions]).toEqual([2, 3, 4, 5, 6]);
  expect(() =>
    RelationshipHelper.resolve(batch, {
      links: [{ ...link, evidence: [45] }],
    }),
  ).toThrow();
});

it('locates progress in a long meeting without new actions or decisions', () => {
  const turns = Array.from({ length: 400 }, (_, i) => ({
    ...input.turns[0],
    position: i + 1,
    text: i === 350 ? 'The warehouse audit is complete.' : 'word '.repeat(30),
  }));
  const prepared = RelationshipContextHelper.prepare({
    ...input,
    turns,
    items: [{ ...input.items[2], summary: 'Complete the warehouse audit.' }],
  });
  expect([...prepared.positions]).toEqual([350, 351, 352]);
});

it('drops excess history including its metadata without losing current evidence', () => {
  const large = {
    ...input,
    items: [
      input.items[0],
      ...Array.from({ length: 80 }, (_, n) => ({
        ...input.items[2],
        meetingId: 'old-' + n,
        title: 'A'.repeat(1000),
      })),
    ],
  };
  const prepared = RelationshipContextHelper.prepare(large);
  const payload = JSON.parse(prepared.payload);
  expect(
    Buffer.byteLength(JSON.stringify(payload.history)),
  ).toBeLessThanOrEqual(24576);
  expect(payload.history.length).toBeGreaterThan(0);
  expect(prepared.items.length).toBe(payload.history.length + 1);
  expect(payload.turns[0][0]).toBe(4);
});

it('keeps reference ranges disjoint across the combined item and history tables', () => {
  const current = { ...prepared, items: prepared.items.slice(0, 2) };
  const history = prepared.items.slice(2);
  expect(
    RelationshipHelper.resolve(
      current,
      { links: [{ ...link, source: 101 }] },
      history,
    ),
  ).toMatchObject([{ sourceId: 'c', targetId: 'a' }]);
  for (const source of [3, 100, 103])
    expect(() =>
      RelationshipHelper.resolve(
        current,
        { links: [{ ...link, source }] },
        history,
      ),
    ).toThrow('No valid relationship');
});
