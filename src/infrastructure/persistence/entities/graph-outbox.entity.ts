import { Check, Column, Entity, PrimaryColumn } from 'typeorm';

@Entity('graph_outbox')
@Check('singleton')
export class GraphOutbox {
  @PrimaryColumn('boolean', { default: true })
  singleton: boolean;

  @Column('integer', { default: 1 })
  version: number;

  @Column('integer', { default: 0 })
  published: number;
}
