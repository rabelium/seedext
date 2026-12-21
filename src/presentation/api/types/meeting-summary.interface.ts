export interface MeetingSummary {
  id: string;
  title: string;
  organizationName: string;
  ownerName: string;
  actionCount: number;
  decisionCount: number;
  isExtracting: boolean;
  startedAt: string;
  durationMinutes: number;
  access: 'owner' | 'participant' | 'shared';
}
