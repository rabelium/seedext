import { Column, Entity, ForeignKey, PrimaryColumn } from 'typeorm';
import type { ActionStatusRequest, ItemFields } from '../types';
import { Item } from './item.entity';
import { User } from './user.entity';

@Entity('item_revisions')
export class ItemRevision {
  @ForeignKey(() => Item, { onDelete: 'CASCADE' })
  @PrimaryColumn('varchar', { name: 'item_id' })
  itemId: string;

  @PrimaryColumn('integer')
  version: number;

  @ForeignKey(() => User)
  @Column('varchar', { name: 'actor_id' })
  actorId: string;

  @Column('timestamptz', { name: 'changed_at', default: () => 'now()' })
  changedAt: Date;

  @Column('jsonb', { name: 'previous_fields' })
  previousFields: ItemFields;

  @Column('jsonb', { name: 'next_fields' })
  nextFields: ItemFields;

  @Column('jsonb', { nullable: true })
  transition: {
    from: ActionStatusRequest['status'];
    to: ActionStatusRequest['status'];
    override: ActionStatusRequest['override'];
  } | null;
}
