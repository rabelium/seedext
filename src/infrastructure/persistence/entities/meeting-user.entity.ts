import { Column, ForeignKey, PrimaryColumn } from 'typeorm';
import { Meeting } from './meeting.entity';

// The organization always identifies the meeting, even for an external recipient.
@ForeignKey(
  () => Meeting,
  ['organizationId', 'meetingId'],
  ['organizationId', 'id'],
  { onDelete: 'CASCADE' },
)
export abstract class MeetingUser {
  @Column('varchar', { name: 'organization_id' })
  organizationId: string;

  @PrimaryColumn('varchar', { name: 'meeting_id' })
  meetingId: string;

  @PrimaryColumn('varchar', { name: 'user_id' })
  userId: string;
}
