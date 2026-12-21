import {
  Check,
  Column,
  Entity,
  ForeignKey,
  PrimaryColumn,
  TableInheritance,
  Unique,
} from 'typeorm';
import type { ItemFields } from '../types';
import { ExtractionRun } from './extraction-run.entity';
import { Meeting } from './meeting.entity';

@Entity('items')
@TableInheritance({ column: { name: 'type', type: 'varchar' } })
@Check("review IN ('pending', 'confirmed', 'dismissed')")
@Check('length(btrim(summary)) > 0')
@Check(
  'item_assignments',
  `
  (type = 'decision' AND deadline IS NULL AND cardinality(assignees) = 0 AND cardinality(assignee_ids) = 0)
  OR (type = 'action' AND (review <> 'confirmed' OR cardinality(assignees) > 0))
`,
)
@Unique(['meetingId', 'position'])
@Unique(['organizationId', 'id'])
@ForeignKey(
  () => Meeting,
  ['organizationId', 'meetingId'],
  ['organizationId', 'id'],
  { onDelete: 'CASCADE' },
)
@Check('position > 0')
@Check("type IN ('action', 'decision')")
@Check(
  'action_status',
  `
  (type = 'decision' AND work_status IS NULL AND status_changed_at IS NULL) OR
  (type = 'action' AND work_status IS NOT NULL AND work_status IN ('open', 'completed', 'cancelled')
   AND (work_status = 'open' OR status_changed_at IS NOT NULL))
`,
)
export class Item {
  @PrimaryColumn('varchar', { default: () => 'gen_random_uuid()::text' })
  id: string;

  @Column('varchar', { name: 'organization_id' })
  organizationId: string;

  @ForeignKey(() => ExtractionRun, { onDelete: 'CASCADE' })
  @Column('varchar', { name: 'meeting_id' })
  meetingId: string;

  @Column('integer')
  position: number;

  @Column('varchar')
  type: 'action' | 'decision';

  @Column('text')
  summary: string;

  @Column('varchar')
  review: ItemFields['review'];

  @Column('integer', { default: 1 })
  version: number;
}
