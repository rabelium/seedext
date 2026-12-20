export interface MeetingSummary {
  id: string;
  title: string;
  organizationName: string;
  ownerName: string;
  startedAt: string;
  durationMinutes: number;
  access: 'owner' | 'participant' | 'shared';
}
