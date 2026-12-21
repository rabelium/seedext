import { Column, Entity, ForeignKey, PrimaryColumn } from 'typeorm';
import { ItemRelation } from './item-relation.entity';
import { User } from './user.entity';

@Entity('relation_reviews')
export class RelationReview {
  @ForeignKey(() => ItemRelation, { onDelete: 'CASCADE' })
  @PrimaryColumn('varchar', { name: 'relation_id' })
  relationId: string;

  @PrimaryColumn('boolean')
  accepted: boolean;

  @ForeignKey(() => User)
  @Column('varchar', { name: 'actor_id' })
  actorId: string;

  @Column('timestamptz', { name: 'reviewed_at', default: () => 'now()' })
  reviewedAt: Date;
}
