import { Item } from '../models';
import type { ItemPort, ItemRequest } from '../ports';

export class GetItemUseCase {
  constructor(private readonly port: ItemPort) {}

  async execute(input: ItemRequest): Promise<Item | null> {
    const row = await this.port.getItem(input);
    return row ? new Item(row) : null;
  }
}
