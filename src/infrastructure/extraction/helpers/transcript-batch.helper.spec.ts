import { FixtureHelper } from '../../persistence/helpers';
import type { ExtractionInput } from '../types';
import { TranscriptBatchHelper } from './transcript-batch.helper';

const turns = [1, 2, 3].map((position) => ({
  position,
  speaker: 'P',
  text: 'Work',
  startMs: 0,
  endMs: 1,
}));
const input: ExtractionInput = {
  startedAt: '2026-01-01T10:00:00Z',
  timeZone: 'Europe/Paris',
  language: 'en',
  participants: ['A', 'B', 'B'],
  turns,
};
const action = {
  type: 'action' as const,
  summary: 'Draft report',
  assignees: ['A'],
  evidence: [1],
  deadline: null,
  reviewReason: null,
};

it('covers every workshop turn with limited overlap and preserves turn numbering', async () => {
  const { meetings } = await FixtureHelper.load(
    new URL('../../fixtures/', import.meta.url),
  );
  const workshop = meetings.find((record) => record.meeting.id === 'm-004')!;
  const batches = TranscriptBatchHelper.split(workshop.turns);
  expect(batches.length).toBeGreaterThan(1);
  expect(new Set(batches.flat()).size).toBe(1142);
  for (const [index, batch] of batches.entries()) {
    if (index) expect(batch.slice(0, 6)).toEqual(batches[index - 1].slice(-6));
    expect(
      Buffer.byteLength(
        JSON.stringify(batch.map((t) => [t.position, t.speaker, t.text])),
      ),
    ).toBeLessThanOrEqual(32768);
  }
  expect(() =>
    TranscriptBatchHelper.split([{ ...turns[0], text: 'x'.repeat(32768) }]),
  ).toThrow();
});

it('merges overlap, reconciles later corrections and removes withdrawn proposals', () => {
  const previous = TranscriptBatchHelper.merge(input, turns, [], {
    items: [
      { item: { ...action }, replaces: null },
      { item: { ...action, evidence: [2] }, replaces: null },
      { item: { ...action, summary: 'Withdraw this' }, replaces: null },
    ],
    withdrawn: [],
  });
  expect(previous).toHaveLength(2);
  expect(previous[0].evidence).toEqual([1, 2]);
  const final = {
    ...action,
    summary: 'Draft revised report',
    evidence: [1, 3],
  };
  expect(
    TranscriptBatchHelper.merge(input, turns.slice(2), previous, {
      items: [{ item: final, replaces: 1 }],
      withdrawn: [2],
    }),
  ).toEqual([final]);
  expect(() =>
    TranscriptBatchHelper.merge(input, turns.slice(2), [], {
      items: [{ item: final, replaces: null }],
      withdrawn: [],
    }),
  ).toThrow();
});

it('leaves ambiguous and unrecognized names for human review', () => {
  const [candidate] = TranscriptBatchHelper.merge(input, turns, [], {
    items: [
      { item: { ...action, assignees: ['B', 'Unknown'] }, replaces: null },
    ],
    withdrawn: [],
  });
  expect(candidate).toMatchObject({
    assignees: [],
    reviewReason: expect.stringMatching(/assignee/),
  });
});

it('keeps an explicitly named guest as a suggestion without confirming the identity', () => {
  const speech = [
    { ...turns[0], text: 'This is Alex West. I will follow up.' },
  ];
  const [candidate] = TranscriptBatchHelper.merge(
    { ...input, turns: speech },
    speech,
    [],
    {
      items: [
        {
          item: { ...action, assignees: ['Alex West', 'Invented Name'] },
          replaces: null,
        },
      ],
      withdrawn: [],
    },
  );
  expect(candidate).toMatchObject({
    assignees: ['Alex West'],
    reviewReason: expect.stringMatching(/assignee/),
  });
});

it('requires an explicit correction to clear a review flag during overlap', () => {
  const uncertain = { ...action, reviewReason: 'Confirm acceptance' };
  const repeated = { ...action, evidence: [2] };
  const [merged] = TranscriptBatchHelper.merge(input, turns, [uncertain], {
    items: [{ item: repeated, replaces: null }],
    withdrawn: [],
  });
  expect(merged).toMatchObject({
    reviewReason: uncertain.reviewReason,
    evidence: [1, 2],
  });
  const [corrected] = TranscriptBatchHelper.merge(input, turns, [uncertain], {
    items: [{ item: repeated, replaces: 1 }],
    withdrawn: [],
  });
  expect(corrected.reviewReason).toBeNull();
});

it('does not match a guest name inside a longer name', () => {
  const speech = [{ ...turns[0], text: 'This is Alex Weston.' }];
  const [candidate] = TranscriptBatchHelper.merge(
    { ...input, turns: speech },
    speech,
    [],
    {
      items: [
        { item: { ...action, assignees: ['Alex West'] }, replaces: null },
      ],
      withdrawn: [],
    },
  );
  expect(candidate).toMatchObject({
    assignees: [],
    reviewReason: expect.any(String),
  });
});
