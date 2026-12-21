import { Item, ItemChange, type ItemFields } from '../models';
import type { ItemPort, ItemRequest } from '../ports';

export class CorrectItemUseCase {
  constructor(private readonly port: ItemPort) {}

  async execute(
    input: ItemRequest,
    version: number,
    patch: Partial<ItemFields>,
  ): Promise<ItemChange> {
    const row = await this.port.getItem(input);
    if (!row?.canEdit) return new ItemChange('missing');
    if (version !== row.version) return new ItemChange('conflict');
    const fields = new Item(row).correction(patch);
    if (!fields) return new ItemChange('invalid');
    return new ItemChange(
      await this.port.correctItem({ ...input, version, fields }),
    );
  }
}
