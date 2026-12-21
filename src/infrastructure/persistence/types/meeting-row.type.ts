import type { Meeting } from '../entities';

export type MeetingRow<TDate = Date> = Pick<
  Meeting,
  'id' | 'title' | 'organizationId' | 'ownerId' | 'durationMinutes'
> & {
  organizationName: string;
  ownerName: string;
  actionCount: number;
  decisionCount: number;
  isExtracting: boolean;
  startedAt: TDate;
  isParticipant: boolean;
  isShared: boolean;
};
