import { Column, Entity, ForeignKey, Unique } from 'typeorm';
import { Organization } from './organization.entity.js';
import { SourceRecord } from './source-record.entity.js';

@Entity('users')
@Unique(['organizationId', 'id'])
export class User extends SourceRecord {
  @ForeignKey(() => Organization)
  @Column('varchar', { name: 'organization_id' })
  organizationId: string;

  @Column('varchar')
  name: string;

  @Column('varchar', { unique: true })
  email: string;

  @Column('varchar')
  title: string;

  @Column('enum', { enum: ['admin', 'member'] })
  role: 'admin' | 'member';
}
