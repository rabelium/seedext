import type {
  Meeting,
  Organization,
  Transcript,
  TranscriptTurn,
  User,
} from '@seedext/domain';
import { meetingsMapper } from './meetings.mapper';
import { transcriptMapper } from './transcript.mapper';

const organization = { id: 'org-1', name: 'Example' } satisfies Organization;
const user = {
  id: 'u-1',
  name: 'Owner',
  organizationId: organization.id,
} satisfies User;
const meeting = {
  id: 'm-1',
  title: 'Monthly review',
  organization,
  owner: user,
  startedAt: new Date('2026-10-19T10:00:00+02:00'),
  durationMinutes: 25,
  actionCount: 12,
  decisionCount: 0,
  isExtracting: false,
  access: 'participant',
} satisfies Meeting;

it('flattens the owner and organization and converts the meeting time to UTC', () => {
  expect(meetingsMapper.parse([meeting])).toStrictEqual([
    {
      id: 'm-1',
      title: 'Monthly review',
      organizationName: 'Example',
      ownerName: 'Owner',
      startedAt: '2026-10-19T08:00:00.000Z',
      durationMinutes: 25,
      actionCount: 12,
      decisionCount: 0,
      isExtracting: false,
      access: 'participant',
    },
  ]);
  expect(meetingsMapper.parse(null)).toBeNull();
  expect(meetingsMapper.parse([])).toStrictEqual([]);
});

it.each([
  { startedAt: new Date('invalid') },
  { startedAt: '2026-10-19T08:00:00.000Z' },
  { access: 'admin' },
  { durationMinutes: 0 },
  { actionCount: -1 },
  { decisionCount: 1.5 },
  { owner: { ...user, name: null } },
])('rejects invalid meeting fields before serialization %o', (invalid) => {
  expect(
    meetingsMapper.safeParse([meeting, { ...meeting, ...invalid }]).success,
  ).toBe(false);
});

it('preserves transcript text and timing while dropping fields outside the public turn', () => {
  const turn = {
    position: 1,
    speaker: 'Owner',
    startMs: 100,
    endMs: 200,
    text: '  Hello!\n',
  } satisfies TranscriptTurn;
  const transcript = {
    meetingId: meeting.id,
    turns: [turn],
  } satisfies Transcript;
  expect(transcriptMapper.parse(transcript)).toStrictEqual([turn]);
  expect(
    transcriptMapper.parse({
      meetingId: meeting.id,
      turns: [{ ...turn, privateNote: 'hidden' }],
    }),
  ).toStrictEqual([turn]);
  const invalid = transcriptMapper.safeParse({
    meetingId: meeting.id,
    turns: [{ ...turn, endMs: 99 }],
  });
  expect(invalid.error?.issues[0].path).toEqual(['turns', 0, 'endMs']);
});
