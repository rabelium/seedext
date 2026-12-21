import {
  Controller,
  Get,
  Patch,
  Put,
  Delete,
  Param,
  Body,
  Header,
  HttpCode,
  BadRequestException,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { EventBus } from '@rabelium/cqrs';
import type {
  Item,
  ItemChange,
  ItemRequest,
  WorkspaceMessages,
} from '../types';

@Controller('organizations/:organizationId/users/:userId/items')
export class ItemsController {
  constructor(private readonly bus: EventBus<WorkspaceMessages>) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  shared(@Param() viewer: Omit<ItemRequest, 'itemId'>): Promise<Item[]> {
    return this.bus.execute('items.shared.v1', viewer);
  }

  @Get(':itemId')
  @Header('Cache-Control', 'private, no-store')
  async get(@Param() target: ItemRequest): Promise<Item> {
    const item = await this.bus.execute('items.get.v1', target);
    if (!item) throw new NotFoundException();
    return item;
  }

  @Patch(':itemId/status')
  @HttpCode(204)
  async status(
    @Param() target: ItemRequest,
    @Body() change: unknown,
  ): Promise<void> {
    this.check(await this.bus.execute('items.status.v1', { target, change }));
  }

  @Patch(':itemId')
  @HttpCode(204)
  async correct(
    @Param() target: ItemRequest,
    @Body() patch: unknown,
  ): Promise<void> {
    this.check(await this.bus.execute('items.correct.v1', { target, patch }));
  }

  @Put(':itemId/shares/:recipientId')
  @HttpCode(204)
  async share(
    @Param() target: ItemRequest & { recipientId: string },
  ): Promise<void> {
    this.check(
      await this.bus.execute('items.share.v1', { ...target, grant: true }),
    );
  }

  @Delete(':itemId/shares/:recipientId')
  @HttpCode(204)
  async revoke(
    @Param() target: ItemRequest & { recipientId: string },
  ): Promise<void> {
    this.check(
      await this.bus.execute('items.share.v1', { ...target, grant: false }),
    );
  }

  private check(status: ItemChange): void {
    if (status === 'missing') throw new NotFoundException();
    if (status === 'invalid') throw new BadRequestException();
    if (status === 'blocked')
      throw new ConflictException('Open prerequisites require confirmation');
    if (status === 'conflict') throw new ConflictException();
  }
}
