import { Check, Column, Entity, ForeignKey, PrimaryColumn } from 'typeorm';
import { Meeting } from './meeting.entity.js';

@Entity('transcript_turns')
@ForeignKey(
  () => Meeting,
  ['organizationId', 'meetingId'],
  ['organizationId', 'id'],
  { name: 'fk_transcript_turns_meeting', onDelete: 'CASCADE' },
)
@Check('ck_transcript_turns_position', 'position > 0')
@Check('ck_transcript_turns_timing', 'start_ms >= 0 AND end_ms >= start_ms')
export class TranscriptTurn {
  @Column('varchar', { name: 'organization_id' })
  organizationId: string;

  @PrimaryColumn('varchar', {
    name: 'meeting_id',
    primaryKeyConstraintName: 'pk_transcript_turns',
  })
  meetingId: string;

  @PrimaryColumn('integer', { primaryKeyConstraintName: 'pk_transcript_turns' })
  position: number;

  @Column('text')
  speaker: string;

  @Column('integer', { name: 'start_ms' })
  startMs: number;

  @Column('integer', { name: 'end_ms' })
  endMs: number;

  @Column('text')
  text: string;
}
