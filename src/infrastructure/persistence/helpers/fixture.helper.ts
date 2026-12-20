import { readFile } from 'node:fs/promises';
import type { z } from 'zod';
import type { Fixtures, MeetingFixture } from '../types';
import {
  meetingValidator,
  organizationValidator,
  transcriptValidator,
  userValidator,
} from '../validators';

export class FixtureHelper {
  static async load(directory: URL): Promise<Fixtures> {
    const [organizations, users, meetings] = await Promise.all([
      this.read(
        new URL('organizations.json', directory),
        organizationValidator.array(),
      ),
      this.read(new URL('users.json', directory), userValidator.array()),
      this.read(new URL('meetings.json', directory), meetingValidator.array()),
    ]);
    const userIds = new Set(users.map((user) => user.id));

    return {
      organizations,
      users: users.map(({ organization_id, ...user }) => ({
        ...user,
        organizationId: organization_id,
      })),
      meetings: await Promise.all(
        meetings.map((meeting) =>
          this.loadMeeting(directory, meeting, userIds),
        ),
      ),
    };
  }

  private static async read<T>(file: URL, validator: z.ZodType<T>): Promise<T> {
    const content = await readFile(file, 'utf8');
    return validator.parse(JSON.parse(content));
  }

  private static async loadMeeting(
    directory: URL,
    meeting: z.infer<typeof meetingValidator>,
    userIds: ReadonlySet<string>,
  ): Promise<MeetingFixture> {
    const transcript = await this.read(
      new URL(meeting.transcript, directory),
      transcriptValidator,
    );
    if (transcript.meeting_id !== meeting.id) {
      throw new Error(`Mismatched transcription for ${meeting.id}`);
    }

    const reference = {
      organizationId: meeting.organization_id,
      meetingId: meeting.id,
    };
    for (const id of meeting.shared_with) {
      if (!userIds.has(id))
        throw new Error(`Unknown user ${id} on ${meeting.id}`);
    }

    return {
      meeting: {
        id: meeting.id,
        organizationId: meeting.organization_id,
        ownerId: meeting.owner_id,
        title: meeting.title,
        startedAt: new Date(meeting.started_at),
        durationMinutes: meeting.duration_minutes,
        languages: meeting.language.split(',').map((lang) => lang.trim()),
        source: meeting.source,
        externalParticipants: meeting.external_participants,
      },
      participants: meeting.participant_ids.map((userId) => ({
        ...reference,
        userId,
      })),
      shares: meeting.shared_with.map((userId) => ({ ...reference, userId })),
      turns: transcript.turns.map((turn, index) => ({
        ...reference,
        position: index + 1,
        speaker: turn.speaker,
        startMs: Math.round(turn.start * 1000),
        endMs: Math.round(turn.end * 1000),
        text: turn.text,
      })),
    };
  }
}
