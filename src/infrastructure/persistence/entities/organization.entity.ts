import { Column, Entity } from 'typeorm';
import { SourceRecord } from './source-record.entity.js';

@Entity('organizations')
export class Organization extends SourceRecord {
  @Column('varchar')
  name: string;

  @Column('varchar')
  sector: string;
}
