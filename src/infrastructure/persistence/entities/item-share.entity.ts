import {
  Check,
  Column,
  Entity,
  ForeignKey,
  Index,
  PrimaryColumn,
} from 'typeorm';
import { Item } from './item.entity';
import { User } from './user.entity';

@Entity('item_shares')
@Check('recipient_id <> grantor_id')
@Index('item_shares_recipient', ['recipientId'], {
  where: 'revoked_at IS NULL',
})
@ForeignKey(
  () => Item,
  ['organizationId', 'itemId'],
  ['organizationId', 'id'],
  { onDelete: 'CASCADE' },
)
@ForeignKey(
  () => User,
  ['organizationId', 'recipientId'],
  ['organizationId', 'id'],
)
@ForeignKey(
  () => User,
  ['organizationId', 'grantorId'],
  ['organizationId', 'id'],
)
export class ItemShare {
  @Column('varchar', { name: 'organization_id' })
  organizationId: string;

  @PrimaryColumn('varchar', { name: 'item_id' })
  itemId: string;

  @PrimaryColumn('varchar', { name: 'recipient_id' })
  recipientId: string;

  @Column('varchar', { name: 'grantor_id' })
  grantorId: string;

  @Column('timestamptz', { name: 'granted_at', default: () => 'now()' })
  grantedAt: Date;

  @Column('timestamptz', { name: 'revoked_at', nullable: true })
  revokedAt: Date | null;
}
