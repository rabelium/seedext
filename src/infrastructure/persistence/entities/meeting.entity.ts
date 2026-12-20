import { Check, Column, Entity, ForeignKey, Unique } from 'typeorm';
import type { ExternalParticipant } from './external-participant.interface.js';
import { Organization } from './organization.entity.js';
import { SourceRecord } from './source-record.entity.js';
import { User } from './user.entity.js';

@Entity('meetings')
@Unique(['organizationId', 'id'])
@ForeignKey(() => User, ['organizationId', 'ownerId'], ['organizationId', 'id'])
@Check('duration_minutes > 0')
@Check("jsonb_typeof(external_participants) = 'array'")
export class Meeting extends SourceRecord {
  @ForeignKey(() => Organization)
  @Column('varchar', { name: 'organization_id' })
  organizationId: string;

  @Column('varchar', { name: 'owner_id' })
  ownerId: string;

  @Column('varchar')
  title: string;

  @Column('timestamptz', { name: 'started_at' })
  startedAt: Date;

  @Column('integer', { name: 'duration_minutes' })
  durationMinutes: number;

  @Column('text', { array: true })
  languages: string[];

  @Column('enum', { enum: ['assistant', 'import'] })
  source: 'assistant' | 'import';

  @Column('jsonb', {
    name: 'external_participants',
    default: [],
  })
  externalParticipants: ExternalParticipant[];
}
