import { readFile } from 'node:fs/promises';
import { Injectable } from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import type { ExtractionResult } from '../extraction';
import { relationshipFixtureValidator } from './validators';

@Injectable()
export class CuratedRelationshipsService {
  private candidates?: string;

  async reconcile(db: EntityManager): Promise<void> {
    if (!this.candidates) {
      const fixtures = new URL('../../fixtures/', import.meta.url);
      const runs: Record<
        string,
        { fingerprint: string; items: ExtractionResult['items'] }
      > = JSON.parse(
        await readFile(new URL('extractions.v2.json', fixtures), 'utf8'),
      );
      const links = relationshipFixtureValidator.parse(
        JSON.parse(
          await readFile(new URL('relationships.json', fixtures), 'utf8'),
        ),
      );
      this.candidates = JSON.stringify(
        links.map((link) => ({
          ...link,
          source:
            link.source === null
              ? null
              : runs[link.meeting].items[link.source - 1],
          target: runs[link.targetMeeting].items[link.target - 1],
          fromHash: runs[link.meeting].fingerprint,
          toHash: runs[link.targetMeeting].fingerprint,
        })),
      );
    }
    // The curated positions refer only to the historical snapshot. A model may
    // reorder or omit items. Match unique evidence and ask for review on rewording.
    await db.query(
      `
    WITH candidates AS (
      SELECT i.*, run.result->'items'->(i.position-1) AS original
      FROM items i JOIN extraction_runs run ON run.meeting_id=i.meeting_id
      WHERE run.status='completed'
    ), matches AS (
      SELECT *,count(*) OVER(PARTITION BY meeting_id,type,original->'evidence') AS occurrences
      FROM candidates
    )
    INSERT INTO item_relations(organization_id,source_meeting_id,source_id,target_id,kind,evidence,observation,reason,proposed_status)
    SELECT m.organization_id,m.id,s.id,t.id,c.kind,c.evidence,c.observation,
      coalesce(c.reason,CASE WHEN s.original->>'summary' IS DISTINCT FROM c.source->>'summary'
        OR t.original->>'summary' IS DISTINCT FROM c.target->>'summary'
        THEN 'Verify that the cited outcomes match this relationship.' END),c.proposal
    FROM jsonb_to_recordset($1::jsonb) AS c(
      kind text, meeting text, source jsonb, "targetMeeting" text, target jsonb, evidence int[],
      observation text, reason text, proposal text, "fromHash" text, "toHash" text)
    JOIN meetings m ON m.id=c.meeting
    JOIN extraction_runs a ON a.meeting_id=m.id AND a.fingerprint=c."fromHash"
    JOIN extraction_runs b ON b.meeting_id=c."targetMeeting" AND b.fingerprint=c."toHash"
    JOIN matches t ON t.meeting_id=b.meeting_id AND t.organization_id=m.organization_id
      AND t.type=c.target->>'type' AND t.original->'evidence'=c.target->'evidence' AND t.occurrences=1
    LEFT JOIN matches s ON s.meeting_id=m.id
      AND s.type=c.source->>'type' AND s.original->'evidence'=c.source->'evidence' AND s.occurrences=1
    WHERE a.status='completed' AND b.status='completed' AND (s.id IS NOT NULL OR c.kind='UPDATES')
      AND NOT EXISTS (
        SELECT 1 FROM item_relations existing
        WHERE existing.source_meeting_id=m.id AND existing.source_id IS NOT DISTINCT FROM s.id
          AND existing.target_id=t.id AND existing.kind=c.kind AND existing.proposed_status IS NOT DISTINCT FROM c.proposal
      )
    ON CONFLICT (source_meeting_id,source_id,kind,target_id)
    DO UPDATE SET proposed_status=excluded.proposed_status
    WHERE item_relations.proposed_status IS DISTINCT FROM excluded.proposed_status
  `,
      [this.candidates],
    );
  }
}
