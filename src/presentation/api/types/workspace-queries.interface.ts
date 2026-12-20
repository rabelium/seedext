import type { Message } from '@rabelium/cqrs';
import type { DirectoryEntry } from './directory-entry.interface';
import type { MeetingSummary } from './meeting-summary.interface';
import type { TranscriptTurn } from './transcript-turn.interface';

export interface WorkspaceQueries {
  'directory.organizations.v1': Message<void, DirectoryEntry[]>;
  'directory.users.v1': Message<{ organizationId: string }, DirectoryEntry[]>;
  'meetings.visible.v1': Message<
    { organizationId: string; userId: string },
    MeetingSummary[] | null
  >;
  'meetings.transcript.v1': Message<
    { organizationId: string; userId: string; meetingId: string },
    TranscriptTurn[] | null
  >;
}
