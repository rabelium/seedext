import { Column, Entity, ForeignKey, PrimaryColumn } from 'typeorm';
import type { ExtractionResult } from '../../extraction';
import { Meeting } from './meeting.entity';

@Entity('extraction_runs')
export class ExtractionRun {
  @ForeignKey(() => Meeting, { onDelete: 'CASCADE' })
  @PrimaryColumn('varchar', { name: 'meeting_id' })
  meetingId: string;

  @Column('varchar', { default: 'queued' })
  status: 'queued' | 'processing' | 'completed' | 'failed';

  @Column('varchar', { name: 'relationship_status', default: 'queued' })
  relationshipStatus: ExtractionRun['status'];

  @Column('integer', { name: 'relationship_attempt', default: 0 })
  relationshipAttempt: number;

  @Column('integer', { default: 0 })
  attempt: number;

  @Column('varchar', { nullable: true })
  provider: string | null;

  @Column('varchar', { nullable: true })
  fingerprint: string | null;

  @Column('timestamptz', { name: 'started_at', nullable: true })
  startedAt: Date | null;

  @Column('timestamptz', { name: 'finished_at', nullable: true })
  finishedAt: Date | null;

  @Column('jsonb', { nullable: true })
  result: ExtractionResult | null;
}
