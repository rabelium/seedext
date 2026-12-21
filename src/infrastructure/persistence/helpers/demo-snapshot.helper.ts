import { readFile } from 'node:fs/promises';
import { In, type EntityManager } from 'typeorm';
import type { z } from 'zod';
import { ExtractionHelper } from '../../extraction/helpers';
import { ExtractionRun, Item, ItemRelation } from '../entities';
import type { MeetingFixture } from '../types';
import { demoSnapshotValidator } from '../validators';

export class DemoSnapshotHelper {
  static async load(directory: URL, meetings: MeetingFixture[]) {
    const file = await readFile(new URL('demo.json', directory), 'utf8');
    const snapshot = demoSnapshotValidator.parse(JSON.parse(file));
    if (Object.keys(snapshot).length !== meetings.length)
      throw new Error('Unexpected demo meeting count');
    for (const { meeting, turns } of meetings) {
      const run = snapshot[meeting.id];
      if (run?.fingerprint !== ExtractionHelper.fingerprint(turns))
        throw new Error('Demo transcript mismatch for ' + meeting.id);
      if (
        run.result.items.some((item) =>
          item.evidence.some((n) => n > turns.length),
        )
      )
        throw new Error('Invalid demo evidence for ' + meeting.id);
    }
    return snapshot;
  }

  static async restore(
    db: EntityManager,
    snapshot: z.infer<typeof demoSnapshotValidator>,
  ): Promise<void> {
    // The usual extraction trigger creates the items and resolves assignees.
    await db.insert(
      ExtractionRun,
      Object.entries(snapshot).map(([meetingId, run]) => ({
        meetingId,
        status: 'completed' as const,
        relationshipStatus: 'completed' as const,
        provider: 'demo',
        fingerprint: run.fingerprint,
        result: run.result,
      })),
    );

    // Positions are stable across installs. Database IDs are generated locally.
    const items = await db.find(Item, {
      select: {
        id: true,
        organizationId: true,
        meetingId: true,
        position: true,
      },
      where: { meetingId: In(Object.keys(snapshot)) },
    });
    const index = new Map(
      items.map((item) => [item.meetingId + ':' + item.position, item]),
    );
    const relations = Object.entries(snapshot).flatMap(([detectedIn, run]) =>
      run.links.map(
        ({
          sourceMeetingId,
          source,
          targetMeetingId,
          target,
          proposal,
          ...link
        }) => {
          const from =
            source === null ? null : index.get(sourceMeetingId + ':' + source);
          const to = index.get(targetMeetingId + ':' + target);
          if (!to || from === undefined)
            throw new Error('Unknown demo relationship endpoint');
          return {
            ...link,
            organizationId: to.organizationId,
            detectedIn,
            sourceMeetingId,
            sourceId: from?.id ?? null,
            targetId: to.id,
            proposedStatus: proposal,
          };
        },
      ),
    );
    await db.insert(ItemRelation, relations);
  }
}
