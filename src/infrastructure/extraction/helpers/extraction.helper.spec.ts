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
  meetingId: 'demo',
  turns,
  attempt: 1,
  fingerprint: ExtractionHelper.fingerprint(turns),
};
const item = {
  type: 'action',
  summary: 'Send minutes',
  assignees: ['A'],
  timing: null,
  condition: null,
  reviewReason: null,
  evidence: [1],
};
const usage = { inputTokens: 15, outputTokens: 20 };

it('binds replay to the ordered transcript, including the speaker', () => {
  expect(
    ExtractionHelper.fingerprint([{ ...turns[0], speaker: 'B' }]),
  ).not.toBe(input.fingerprint);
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
  { timing: ' ' },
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
