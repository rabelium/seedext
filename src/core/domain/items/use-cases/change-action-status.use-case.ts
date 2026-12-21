import { ItemChange } from '../models';
import type { ActionStatusRequest, ItemPort } from '../ports';

export class ChangeActionStatusUseCase {
  constructor(private readonly port: ItemPort) {}

  async execute(input: ActionStatusRequest): Promise<ItemChange> {
    const { itemId, userId, organizationId, version, status, override } = input;
    const item = await this.port.getItem({ itemId, userId, organizationId });
    if (item?.type !== 'action' || item.review !== 'confirmed' || !item.work)
      return new ItemChange('missing');
    const work = item.work;
    const cancelling = status === 'cancelled' || work.status === 'cancelled';
    if (!(cancelling ? work.canCancel : work.canComplete))
      return new ItemChange('missing');
    if (version !== item.version) return new ItemChange('conflict');
    if (status === work.status)
      return new ItemChange(override.length ? 'invalid' : 'ok');
    if (work.status !== 'open' && status !== 'open')
      return new ItemChange('invalid');

    if (status !== 'completed' && override.length)
      return new ItemChange('invalid');
    const blockers = status === 'completed' ? work.blockers : [];
    if (blockers.length && !override.length) return new ItemChange('blocked');
    const acknowledged = new Map(
      override.map(({ id, version }) => [id, version]),
    );
    if (
      override.length !== blockers.length ||
      blockers.some(({ id, version }) => acknowledged.get(id) !== version)
    )
      return new ItemChange('conflict');

    return new ItemChange(
      await this.port.changeActionStatus({
        ...input,
        override: blockers.map(({ id, version }) => ({ id, version })),
      }),
    );
  }
}
