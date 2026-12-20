import { Entity, ForeignKey, Index } from 'typeorm';
import { MeetingUser } from './meeting-user.entity';
import { User } from './user.entity';

@Entity('meeting_participants')
@Index(['userId'])
@ForeignKey(() => User, ['organizationId', 'userId'], ['organizationId', 'id'])
export class MeetingParticipant extends MeetingUser {}
