import type { ViewerQuery } from '../../meetings';
import { Item } from '../models';
import type { ItemPort } from '../ports';

export class ListSharedItemsUseCase {
  constructor(private readonly port: ItemPort) {}

  async execute(viewer: ViewerQuery): Promise<Item[]> {
    const rows = await this.port.listSharedItems(viewer);
    return rows.map((row) => new Item(row));
  }
}
