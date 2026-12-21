import { ExtractionHelper } from './extraction.helper';

const turns = [
  {
    position: 1,
    speaker: 'A',
    startMs: 0,
    endMs: 2000,
    text: 'I will send the minutes.',
  },
];
const input = {
  participants: ['A'],
  language: 'en',
  startedAt: '2026-10-19T07:30:00Z',
  timeZone: 'Europe/Paris',
  turns,
};
const item = {
  type: 'action',
  summary: 'Send minutes',
  assignees: ['A'],
  deadline: null,
  reviewReason: null,
  evidence: [1],
};
const usage = { inputTokens: 15, outputTokens: 20 };

it('binds the fingerprint to the ordered transcript, including the speaker', () => {
  expect(
    ExtractionHelper.fingerprint([{ ...turns[0], speaker: 'B' }]),
  ).not.toBe(ExtractionHelper.fingerprint(turns));
});

it('accepts empty results and unresolved work with an explicit reason', () => {
  expect(ExtractionHelper.validate(input, { ...usage, items: [] })).toEqual({
    ...usage,
    items: [],
  });
  const pending = { ...item, assignees: [], reviewReason: 'Unknown speaker' };
  expect(
    ExtractionHelper.validate(input, { ...usage, items: [pending] }).items,
  ).toEqual([pending]);
});

it.each([
  { evidence: [2] },
  { evidence: [1, 1] },
  { evidence: [] },
  { assignees: [] },
  { type: 'decision' },
  { summary: ' ' },
  { summary: 'Invalid\0text' },
  { reviewReason: '\uD800' },
  { deadline: ' ' },
  { timing: 'Friday' },
  { deadline: '2026-04-31' },
  { deadline: '2026-10-19T24:00' },
  { condition: '' },
  { assignees: ['A', ' A '] },
  { assignees: ['a'.repeat(151)] },
  { summary: 'a'.repeat(2001) },
  { shareWith: 'other' },
])('rejects invalid provider output %#', (patch) => {
  expect(() =>
    ExtractionHelper.validate(input, {
      ...usage,
      items: [{ ...item, ...patch }],
    }),
  ).toThrow();
});

it('resolves date-only commitments to the final minute and retains explicit times', () => {
  const deadlines = ['2026-10-19', '2026-10-20T09:15', null];
  const result = ExtractionHelper.validate(input, {
    ...usage,
    items: deadlines.map((deadline) => ({ ...item, deadline })),
  });
  expect(
    result.items.map(
      (candidate) => candidate.type === 'action' && candidate.deadline,
    ),
  ).toEqual(['2026-10-19T23:59', '2026-10-20T09:15', null]);
});

it('keeps schedule details in the decision outcome without action fields', () => {
  const decision = {
    type: 'decision',
    summary: 'Launch on 7 December',
    reviewReason: null,
    evidence: [1],
  };
  expect(
    ExtractionHelper.validate(input, { ...usage, items: [decision] }).items,
  ).toEqual([decision]);
  for (const extra of [
    { deadline: null },
    { assignees: [] },
    { condition: null },
    { timing: 'December' },
  ]) {
    expect(() =>
      ExtractionHelper.validate(input, {
        ...usage,
        items: [{ ...decision, ...extra }],
      }),
    ).toThrow();
  }
});
