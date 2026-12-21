import { Injectable } from '@nestjs/common';
import { CommandHandler, QueryHandler } from '@rabelium/cqrs';
import {
  GetItemUseCase,
  ListSharedItemsUseCase,
  ChangeActionStatusUseCase,
  CorrectItemUseCase,
  ShareItemUseCase,
  type ItemRequest,
  type ShareRequest,
  type ViewerQuery,
} from '@seedext/domain';
import { itemMapper, itemChangeMapper } from '../mappers';
import { correctionValidator, actionStatusValidator } from '../validators';
import type { ItemResponse, ItemChangeResponse } from '../types';

@Injectable()
export class ItemsHandler {
  constructor(
    private readonly listShared: ListSharedItemsUseCase,
    private readonly getItem: GetItemUseCase,
    private readonly changeStatus: ChangeActionStatusUseCase,
    private readonly correctItem: CorrectItemUseCase,
    private readonly shareItem: ShareItemUseCase,
  ) {}

  @QueryHandler('items.shared.v1')
  async shared(viewer: ViewerQuery): Promise<ItemResponse[]> {
    const items = await this.listShared.execute(viewer);
    return itemMapper.array().parse(items);
  }

  @QueryHandler('items.get.v1')
  async get(input: ItemRequest): Promise<ItemResponse | null> {
    const item = await this.getItem.execute(input);
    return itemMapper.nullable().parse(item);
  }

  @CommandHandler('items.status.v1')
  async status({
    target,
    change,
  }: {
    target: ItemRequest;
    change: unknown;
  }): Promise<ItemChangeResponse> {
    const parsed = actionStatusValidator.safeParse(change);
    if (!parsed.success) return 'invalid';
    return itemChangeMapper.parse(
      await this.changeStatus.execute({ ...target, ...parsed.data }),
    );
  }

  @CommandHandler('items.correct.v1')
  async correct({
    target,
    patch,
  }: {
    target: ItemRequest;
    patch: unknown;
  }): Promise<ItemChangeResponse> {
    const correction = correctionValidator.safeParse(patch);
    if (!correction.success) return 'invalid';
    const { version, ...fields } = correction.data;
    return itemChangeMapper.parse(
      await this.correctItem.execute(target, version, fields),
    );
  }

  @CommandHandler('items.share.v1')
  async share(input: ShareRequest): Promise<ItemChangeResponse> {
    return itemChangeMapper.parse(await this.shareItem.execute(input));
  }
}
