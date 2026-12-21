import { isDeepStrictEqual } from 'node:util';
import { Injectable } from '@nestjs/common';
import { QueryHandler, CommandHandler } from '@rabelium/cqrs';
import { In, IsNull, type EntityManager } from 'typeorm';
import { Item, ItemRelation, ItemShare, User } from '../entities';
import { AssigneeHelper } from '../helpers';
import { ItemService } from '../services';
import type {
  ActionStatusRequest,
  ItemAccess,
  ItemRequest,
  ItemRow,
  ItemWrite,
  ItemFields,
} from '../types';

@Injectable()
export class ItemHandler {
  constructor(private readonly items: ItemService) {}

  @QueryHandler('store.items.shared.v1')
  shared(viewer: Omit<ItemRequest, 'itemId'>): Promise<ItemRow[]> {
    return this.items.read(viewer, { inbox: true });
  }

  @QueryHandler('store.items.get.v1')
  async get(input: ItemRequest): Promise<ItemRow | null> {
    const [item] = await this.items.read(input, { itemId: input.itemId });
    return item ?? null;
  }

  @CommandHandler('store.items.status.v1')
  status(input: ActionStatusRequest): Promise<ItemWrite> {
    return this.items.write(input, async (db, item) => {
      if (!item.workStatus) return 'missing';
      const cancelling =
        input.status === 'cancelled' || item.workStatus === 'cancelled';
      if (!(cancelling ? item.canCancel : item.canComplete)) return 'missing';
      if (input.version !== item.version) return 'conflict';

      if (input.status === 'completed') {
        const blockers = await this.lockBlockers(db, input);
        if (!isDeepStrictEqual(blockers, input.override)) return 'conflict';
      }

      if (input.status === item.workStatus) return 'ok';
      return this.items.revise(db, input, item, {
        from: item.workStatus,
        to: input.status,
        override: input.override,
      });
    });
  }

  private async lockBlockers(
    db: EntityManager,
    { userId, itemId }: ItemRequest,
  ): Promise<ActionStatusRequest['override']> {
    // Reopening or confirming a prerequisite can change the visible set.
    // Lock even closed or dismissed prerequisites, in deterministic order.
    await db
      .createQueryBuilder(ItemRelation, 'link')
      .innerJoin(
        'meeting_readers',
        'a',
        'a.meeting_id = link.sourceMeetingId AND a.user_id = :userId',
        { userId },
      )
      .innerJoin(Item, 'target', 'target.id = link.targetId')
      .innerJoin(
        'meeting_readers',
        'b',
        'b.meeting_id = target.meetingId AND b.user_id = :userId',
      )
      .innerJoin(Item, 'source', 'source.id = link.sourceId')
      .select('source.id')
      .where({ kind: 'BLOCKS', targetId: itemId })
      .orderBy('source.id')
      .setLock('pessimistic_read', undefined, ['source'])
      .getRawMany();

    return db
      .createQueryBuilder()
      .from('visible_action_context', 'context')
      .select('context.source_id', 'id')
      .addSelect('context.source_version', 'version')
      .where('context.user_id = :userId AND context.target_id = :itemId', {
        userId,
        itemId,
      })
      .andWhere("context.kind = 'BLOCKS'")
      .orderBy('context.source_id')
      .getRawMany<ActionStatusRequest['override'][number]>();
  }

  @CommandHandler('store.items.correct.v1')
  correct(
    input: ItemRequest & { version: number; fields: ItemFields },
  ): Promise<ItemWrite> {
    return this.items.write(input, async (db, item) => {
      if (!item.canEdit) return 'missing';
      if (item.version !== input.version) return 'conflict';
      if (!item.canReview && input.fields.review !== item.fields.review)
        return 'missing';
      if (isDeepStrictEqual(item.fields, input.fields)) return 'ok';

      const assigneeIds = await this.assignees(
        db,
        input.organizationId,
        item,
        input.fields,
      );
      return this.items.revise(db, input, item, {
        fields: input.fields,
        assigneeIds,
      });
    });
  }

  private async assignees(
    db: EntityManager,
    organizationId: string,
    item: ItemAccess,
    fields: ItemFields,
  ): Promise<string[]> {
    if (!fields.assignees.length) return [];
    const candidates = await db.find(User, {
      select: { id: true, name: true },
      where: { organizationId, name: In(fields.assignees) },
    });
    return AssigneeHelper.resolve(candidates, item, fields.review);
  }

  @CommandHandler('store.items.share.v1')
  share(
    input: ItemRequest & { recipientId: string; grant: boolean },
  ): Promise<ItemWrite> {
    return this.items.write(input, async (db, item) => {
      if (!item.canShare) return 'missing';
      const { organizationId, itemId, userId, recipientId } = input;
      if (!input.grant) {
        await db.update(
          ItemShare,
          {
            itemId,
            recipientId,
            revokedAt: IsNull(),
            ...(item.canReview ? {} : { grantorId: userId }),
          },
          { revokedAt: new Date() },
        );
        return 'ok';
      }

      if (
        recipientId === userId ||
        recipientId === item.ownerId ||
        !(await db.existsBy(User, { organizationId, id: recipientId }))
      )
        return 'invalid';

      // Re-grant a revoked share without replacing an active grantor.
      await db
        .createQueryBuilder()
        .insert()
        .into(ItemShare)
        .values({ organizationId, itemId, recipientId, grantorId: userId })
        .orUpdate(
          ['grantor_id', 'granted_at', 'revoked_at'],
          ['item_id', 'recipient_id'],
          {
            overwriteCondition: { where: 'item_shares.revoked_at IS NOT NULL' },
          },
        )
        .execute();
      return 'ok';
    });
  }
}
