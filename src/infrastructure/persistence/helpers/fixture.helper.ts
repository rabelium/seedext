import { readFile } from 'node:fs/promises';
import type { z } from 'zod';
import {
  meetingValidator,
  organizationValidator,
  transcriptValidator,
  userValidator,
} from '../validators/index.js';

export class FixtureHelper {
  static async load(directory: URL) {
    const [organizations, users, meetings] = await Promise.all([
      this.read(
        new URL('organizations.json', directory),
        organizationValidator.array(),
      ),
      this.read(new URL('users.json', directory), userValidator.array()),
      this.read(new URL('meetings.json', directory), meetingValidator.array()),
    ]);
    const tenants = new Map(
      users.map((user) => [user.id, user.organization_id]),
    );

    return {
      organizations,
      users: users.map(({ organization_id, ...user }) => ({
        ...user,
        organizationId: organization_id,
      })),
      meetings: await Promise.all(
        meetings.map((meeting) =>
          this.loadMeeting(directory, meeting, tenants),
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
    tenants: ReadonlyMap<string, string>,
  ) {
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
    const sharedWith = this.validShares(meeting, tenants);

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
      shares: sharedWith.map((userId) => ({ ...reference, userId })),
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

  private static validShares(
    meeting: z.infer<typeof meetingValidator>,
    tenants: ReadonlyMap<string, string>,
  ) {
    return meeting.shared_with.filter((id) => {
      const tenant = tenants.get(id);
      if (tenant === undefined)
        throw new Error(`Unknown user ${id} on ${meeting.id}`);
      if (tenant === meeting.organization_id) return true;
      console.warn(
        `Skipped cross-organization share from ${meeting.id} to ${id}`,
      );
      return false;
    });
  }
}
