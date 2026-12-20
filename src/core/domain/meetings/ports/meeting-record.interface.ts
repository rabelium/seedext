export interface MeetingRecord {
  id: string;
  title: string;
  organizationId: string;
  organizationName: string;
  ownerId: string;
  ownerName: string;
  startedAt: string;
  durationMinutes: number;
  isParticipant: boolean;
  isShared: boolean;
}
