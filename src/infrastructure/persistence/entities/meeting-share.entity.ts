import { Entity, ForeignKey, Index } from 'typeorm';
import { MeetingUser } from './meeting-user.entity';
import { User } from './user.entity';

@Entity('meeting_shares')
@Index(['userId'])
@ForeignKey(() => User, ['userId'], ['id'], {
  name: 'fk_meeting_shares_recipient',
})
export class MeetingShare extends MeetingUser {}
