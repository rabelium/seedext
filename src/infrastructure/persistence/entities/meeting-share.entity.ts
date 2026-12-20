import { Entity, Index } from 'typeorm';
import { MeetingUser } from './meeting-user.entity.js';

@Entity('meeting_shares')
@Index(['userId'])
export class MeetingShare extends MeetingUser {}
