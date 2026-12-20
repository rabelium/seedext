import type {
  Meeting,
  MeetingParticipant,
  MeetingShare,
  TranscriptTurn,
} from '../entities';

export interface MeetingFixture {
  meeting: Omit<Meeting, 'createdAt' | 'updatedAt'>;
  participants: MeetingParticipant[];
  shares: MeetingShare[];
  turns: TranscriptTurn[];
}
