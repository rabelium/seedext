import { ChildEntity, Column } from 'typeorm';
import type { ActionWork } from '../types';
import { Item } from './item.entity';

@ChildEntity('action')
export class Action extends Item {
  declare type: 'action';

  @Column('text', { array: true, default: [] })
  assignees: string[];

  @Column('varchar', { name: 'assignee_ids', array: true, default: [] })
  assigneeIds: string[];

  @Column('timestamptz', { nullable: true })
  deadline: Date | null;

  @Column('varchar', { name: 'work_status', nullable: true })
  workStatus: ActionWork['status'];

  @Column('timestamptz', { name: 'status_changed_at', nullable: true })
  statusChangedAt: Date | null;
}
