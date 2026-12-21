export interface MeetingRecord {
  id: string;
  title: string;
  organizationId: string;
  organizationName: string;
  ownerId: string;
  ownerName: string;
  actionCount: number;
  decisionCount: number;
  isExtracting: boolean;
  startedAt: string;
  durationMinutes: number;
  isParticipant: boolean;
  isShared: boolean;
}
