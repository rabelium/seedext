import type { Meeting } from '../entities';

export type MeetingRow<TDate = Date> = Pick<
  Meeting,
  'id' | 'title' | 'organizationId' | 'ownerId' | 'durationMinutes'
> & {
  organizationName: string;
  ownerName: string;
  startedAt: TDate;
  isParticipant: boolean;
  isShared: boolean;
};
