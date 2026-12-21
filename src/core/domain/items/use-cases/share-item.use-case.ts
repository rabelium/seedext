import { ItemChange } from '../models';
import type { ItemPort, ShareRequest } from '../ports';

export class ShareItemUseCase {
  constructor(private readonly port: ItemPort) {}

  async execute(input: ShareRequest): Promise<ItemChange> {
    if (input.recipientId === input.userId) return new ItemChange('invalid');
    return new ItemChange(await this.port.shareItem(input));
  }
}
