import { readFileSync } from 'node:fs';
import { meetingValidator } from './meeting.validator';

const [meeting] = JSON.parse(
  readFileSync(
    new URL('../../fixtures/meetings.json', import.meta.url),
    'utf8',
  ),
);

it('accepts the transcript path for the same meeting', () => {
  expect(meetingValidator.parse(meeting)).toEqual(meeting);
});

it.each(['transcripts/m-999.json', '../meetings.json'])(
  'rejects a transcript path outside the meeting fixture: %s',
  (transcript) => {
    const result = meetingValidator.safeParse({ ...meeting, transcript });
    expect(result.error?.issues[0].path).toEqual(['transcript']);
  },
);
