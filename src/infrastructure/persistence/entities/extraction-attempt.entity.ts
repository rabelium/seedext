import { Column, Entity, ForeignKey, PrimaryColumn } from 'typeorm';
import { ExtractionRun } from './extraction-run.entity';

@Entity('extraction_attempts')
export class ExtractionAttempt {
  @ForeignKey(() => ExtractionRun, { onDelete: 'CASCADE' })
  @PrimaryColumn('varchar', { name: 'meeting_id' })
  meetingId: string;

  @PrimaryColumn('varchar', { default: 'items' })
  stage: 'items' | 'relationships';

  @PrimaryColumn('integer')
  attempt: number;

  @Column('varchar')
  provider: string;

  @Column('timestamptz', { name: 'started_at', default: () => 'now()' })
  startedAt: Date;

  @Column('timestamptz', { name: 'updated_at', default: () => 'now()' })
  updatedAt: Date;

  @Column('varchar', { nullable: true })
  outcome: 'completed' | 'failed' | 'interrupted' | null;

  @Column('integer', { name: 'input_tokens', default: 0 })
  inputTokens: number;

  @Column('integer', { name: 'output_tokens', default: 0 })
  outputTokens: number;

  @Column('integer', { name: 'cached_tokens', default: 0 })
  cachedTokens: number;

  @Column('integer', { name: 'reasoning_tokens', default: 0 })
  reasoningTokens: number;
}
