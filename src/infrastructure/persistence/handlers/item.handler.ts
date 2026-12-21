import { isDeepStrictEqual } from 'node:util';
import { Injectable } from '@nestjs/common';
import { QueryHandler, CommandHandler } from '@rabelium/cqrs';
import { ItemService } from '../services';
import type {
  ActionStatusRequest,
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
      const cancelling =
        input.status === 'cancelled' || item.status === 'cancelled';
      if (!(cancelling ? item.canCancel : item.canComplete)) return 'missing';
      if (input.version !== item.version) return 'conflict';

      if (input.status === 'completed') {
        // Lock even closed or dismissed prerequisites. Reopening or confirming
        // one can change the visible set while completion is in progress.
        const params = [input.userId, input.itemId];
        await db.query(
          `
          SELECT s.id FROM item_relations r
          JOIN meeting_readers a ON a.meeting_id=r.source_meeting_id AND a.user_id=$1
          JOIN items t ON t.id=r.target_id
          JOIN meeting_readers b ON b.meeting_id=t.meeting_id AND b.user_id=$1
          JOIN items s ON s.id=r.source_id
          WHERE r.kind='BLOCKS' AND r.target_id=$2 ORDER BY s.id FOR SHARE OF s
          `,
          params,
        );
        // Compare the same ordered snapshot the domain approved, after locking.
        const current = await db.query<ActionStatusRequest['override']>(
          `SELECT source_id AS id, source_version AS version FROM visible_action_context
           WHERE user_id=$1 AND target_id=$2 AND kind='BLOCKS' ORDER BY source_id`,
          params,
        );
        if (!isDeepStrictEqual(current, input.override)) return 'conflict';
      }

      await db.query(
        `
        WITH revision AS (
          INSERT INTO item_revisions(item_id,version,actor_id,previous_fields,next_fields,transition,changed_at)
          SELECT id,version+1,$2,fields,fields,
            jsonb_build_object('from',work_status,'to',$3::varchar,'override',$4::jsonb),clock_timestamp()
          FROM items WHERE id=$1 AND work_status<>$3
          RETURNING item_id,version,changed_at
        )
        UPDATE items i SET work_status=$3,status_changed_at=r.changed_at,version=r.version
        FROM revision r WHERE i.id=r.item_id
      `,
        [
          input.itemId,
          input.userId,
          input.status,
          JSON.stringify(input.override),
        ],
      );
      return 'ok';
    });
  }

  @CommandHandler('store.items.correct.v1')
  correct(
    input: ItemRequest & { version: number; fields: ItemFields },
  ): Promise<ItemWrite> {
    return this.items.write(input, async (db, item) => {
      if (!item.canEdit) return 'missing';
      if (item.version !== input.version) return 'conflict';
      if (!item.canReview && input.fields.review !== item.review)
        return 'missing';

      // Only the owner can authorize a new internal assignee. Text entered
      // by a shared editor can never give anyone additional sharing rights.
      await db.query(
        `
        WITH revision AS (
          INSERT INTO item_revisions(item_id, version, actor_id, previous_fields, next_fields)
          SELECT id, version + 1, $2, fields, $3::jsonb FROM items
          WHERE id = $1 AND fields IS DISTINCT FROM $3::jsonb
          RETURNING item_id, version, next_fields
        )
        UPDATE items i SET fields = r.next_fields, version = r.version, assignee_ids = ARRAY(
          SELECT min(u.id) FROM users u
          WHERE u.organization_id = i.organization_id
            AND (r.next_fields->'assignees') ? u.name
            AND (u.id = ANY(i.assignee_ids) OR ($4 AND (
              NOT (i.fields->'assignees' ? u.name)
              OR (i.fields->>'review' <> 'confirmed' AND r.next_fields->>'review' = 'confirmed')
            )))
          GROUP BY u.name HAVING count(*) = 1
        ) FROM revision r WHERE i.id = r.item_id
        `,
        [
          input.itemId,
          input.userId,
          JSON.stringify(input.fields),
          item.canReview,
        ],
      );
      return 'ok';
    });
  }

  @CommandHandler('store.items.share.v1')
  share(
    input: ItemRequest & { recipientId: string; grant: boolean },
  ): Promise<ItemWrite> {
    return this.items.write(input, async (db, item) => {
      if (!item.canShare) return 'missing';
      const params = [input.itemId, input.userId, input.recipientId];
      if (!input.grant) {
        await db.query(
          `UPDATE item_shares SET revoked_at = now()
           WHERE item_id = $1 AND (grantor_id = $2 OR $4) AND recipient_id = $3 AND revoked_at IS NULL`,
          [...params, item.canReview],
        );
        return 'ok';
      }
      const rows = await db.query<{ id: string }[]>(
        `
        WITH recipient AS (
          SELECT u.id, m.organization_id FROM items i
          JOIN meetings m ON m.id = i.meeting_id
          JOIN users u ON u.organization_id = m.organization_id
          WHERE i.id = $1 AND u.id = $3 AND u.id <> $2 AND u.id <> m.owner_id
        ), granted AS (
          INSERT INTO item_shares(organization_id, item_id, grantor_id, recipient_id)
          SELECT organization_id, $1, $2, id FROM recipient
          ON CONFLICT(item_id, recipient_id) DO UPDATE
          SET revoked_at = NULL, grantor_id = excluded.grantor_id, granted_at = now()
          WHERE item_shares.revoked_at IS NOT NULL
        ) SELECT id FROM recipient
        `,
        params,
      );
      return rows.length ? 'ok' : 'invalid';
    });
  }
}
