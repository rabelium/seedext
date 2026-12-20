import { Column, ForeignKey, PrimaryColumn } from 'typeorm';
import { Meeting } from './meeting.entity.js';
import { User } from './user.entity.js';

// Both foreign keys must agree on the organization, including for direct SQL writes.
@ForeignKey(
  () => Meeting,
  ['organizationId', 'meetingId'],
  ['organizationId', 'id'],
  { onDelete: 'CASCADE' },
)
@ForeignKey(() => User, ['organizationId', 'userId'], ['organizationId', 'id'])
export abstract class MeetingUser {
  @Column('varchar', { name: 'organization_id' })
  organizationId: string;

  @PrimaryColumn('varchar', { name: 'meeting_id' })
  meetingId: string;

  @PrimaryColumn('varchar', { name: 'user_id' })
  userId: string;
}
