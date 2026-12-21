import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { In, type DataSource } from 'typeorm';
import { ExtractionHelper } from '../extraction/helpers';
import { extractionResultValidator } from '../extraction/validators';
import {
  ExtractionAttempt,
  ExtractionRun,
  Item,
  ItemRelation,
} from '../persistence/entities';
import { FixtureHelper } from '../persistence/helpers';
import { EvaluationHelper } from './helpers';
import type { EvaluationSnapshot } from './types';

@Injectable()
export class EvaluationService {
  constructor(@InjectDataSource() private readonly source: DataSource) {}

  async evaluate() {
    const fixtures = await FixtureHelper.load(
      new URL('../../fixtures/', import.meta.url),
    );
    const { runs, items, links, attempts } = await this.loadSnapshot(
      fixtures.meetings.map(({ meeting }) => meeting.id),
    );
    // Human corrections change the item, never the source result or its position.
    const meetings: EvaluationSnapshot['meetings'] = fixtures.meetings.map(
      ({ meeting: { id }, turns }) => {
        const run = runs.find((row) => row.meetingId === id);
        if (
          run?.status !== 'completed' ||
          run.relationshipStatus !== 'completed'
        )
          throw new Error('Incomplete extraction or relationships for ' + id);
        if (run.fingerprint !== ExtractionHelper.fingerprint(turns))
          throw new Error(
            'Transcript differs from the evaluation fixture for ' + id,
          );
        const result = extractionResultValidator.safeParse(run.result);
        if (!result.success)
          throw new Error('Invalid original extraction for ' + id);
        const positions = new Map(
          items
            .filter((item) => item.meetingId === id)
            .map((item) => [item.position, item.id]),
        );
        return {
          id,
          turnCount: turns.length,
          items: result.data.items.map((item, index) => {
            const itemId = positions.get(index + 1);
            if (!itemId) throw new Error('Missing original item for ' + id);
            return { ...item, id: itemId };
          }),
        };
      },
    );
    return EvaluationHelper.score({ meetings, links, attempts });
  }

  private async loadSnapshot(meetingIds: string[]) {
    const ids = In(meetingIds);
    return this.source.transaction('REPEATABLE READ', async (db) => {
      await db.query('SET TRANSACTION READ ONLY');
      return {
        runs: await db.findBy(ExtractionRun, { meetingId: ids }),
        items: await db.find(Item, {
          where: { meetingId: ids },
          select: { id: true, meetingId: true, position: true },
        }),
        links: await db.find(ItemRelation, {
          where: { detectedIn: ids },
          select: {
            detectedIn: true,
            sourceMeetingId: true,
            sourceId: true,
            targetId: true,
            kind: true,
            evidence: true,
            proposedStatus: true,
            reason: true,
          },
        }),
        attempts: await db.findBy(ExtractionAttempt, { meetingId: ids }),
      };
    });
  }
}
