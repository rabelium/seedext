import {
  Check,
  Column,
  Entity,
  ForeignKey,
  PrimaryColumn,
  Unique,
} from 'typeorm';
import type { ActionWork } from '../types';
import { Item } from './item.entity';
import { Meeting } from './meeting.entity';

@Entity('item_relations')
// The migration also enforces NULLS NOT DISTINCT for meeting observations.
@Unique(['sourceMeetingId', 'sourceId', 'kind', 'targetId'])
@ForeignKey(
  () => Meeting,
  ['organizationId', 'sourceMeetingId'],
  ['organizationId', 'id'],
  { onDelete: 'CASCADE' },
)
@ForeignKey(
  () => Item,
  ['organizationId', 'sourceId'],
  ['organizationId', 'id'],
  { onDelete: 'CASCADE' },
)
@ForeignKey(
  () => Item,
  ['organizationId', 'targetId'],
  ['organizationId', 'id'],
  { onDelete: 'CASCADE' },
)
@Check("kind IN ('BLOCKS', 'RESULTS_FROM', 'SUPERSEDES', 'UPDATES')")
@Check('cardinality(evidence) > 0')
@Check('source_id <> target_id')
@Check("(source_id IS NULL) = (kind = 'UPDATES')")
@Check("(observation IS NOT NULL) = (kind = 'UPDATES')")
@Check(
  "(kind = 'UPDATES' AND proposed_status IN ('completed', 'cancelled')) OR proposed_status IS NULL",
)
export class ItemRelation {
  @PrimaryColumn('varchar', { default: () => 'gen_random_uuid()::text' })
  id: string;

  @Column('varchar', { name: 'organization_id' })
  organizationId: string;

  @Column('varchar', { name: 'detected_in', nullable: true })
  detectedIn: string | null;

  @Column('varchar', { name: 'source_meeting_id' })
  sourceMeetingId: string;

  @Column('varchar', { name: 'source_id', nullable: true })
  sourceId: string | null;

  @Column('varchar', { name: 'target_id' })
  targetId: string;

  @Column('varchar')
  kind: 'BLOCKS' | 'RESULTS_FROM' | 'SUPERSEDES' | 'UPDATES';

  @Column('integer', { array: true })
  evidence: number[];

  @Column('text', { nullable: true })
  observation: string | null;

  @Column('text', { nullable: true })
  reason: string | null;

  @Column('varchar', { name: 'proposed_status', nullable: true })
  proposedStatus: Exclude<ActionWork['status'], 'open'> | null;
}
