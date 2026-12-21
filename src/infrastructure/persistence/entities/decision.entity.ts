import { ChildEntity } from 'typeorm';
import { Item } from './item.entity';

@ChildEntity('decision')
export class Decision extends Item {
  declare type: 'decision';
}
