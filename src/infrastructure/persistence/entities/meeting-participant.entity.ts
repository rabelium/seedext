import { Entity, Index } from 'typeorm';
import { MeetingUser } from './meeting-user.entity.js';

@Entity('meeting_participants')
@Index(['userId'])
export class MeetingParticipant extends MeetingUser {}
