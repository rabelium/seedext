import { readFile } from 'node:fs/promises';
import { Injectable } from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import { relationshipFixtureValidator } from './validators';

@Injectable()
export class SimulatedRelationshipsService {
  private candidates?: string;

  async reconcile(db: EntityManager): Promise<void> {
    if (!this.candidates) {
      const fixtures = new URL('../../fixtures/', import.meta.url);
      const runs: Record<string, { fingerprint: string }> = JSON.parse(
        await readFile(new URL('extractions.json', fixtures), 'utf8'),
      );
      const links = relationshipFixtureValidator.parse(
        JSON.parse(
          await readFile(new URL('relationships.json', fixtures), 'utf8'),
        ),
      );
      this.candidates = JSON.stringify(
        links.map((link) => ({
          ...link,
          fromHash: runs[link.meeting].fingerprint,
          toHash: runs[link.targetMeeting].fingerprint,
        })),
      );
    }
    // Candidate positions belong to the immutable provider response. Resolve stable
    // item IDs only once both matching runs exist, regardless of completion order.
    await db.query(
      `
    INSERT INTO item_relations(organization_id,source_meeting_id,source_id,target_id,kind,evidence,observation,reason)
    SELECT m.organization_id,m.id,s.id,t.id,c.kind,c.evidence,c.observation,c.reason
    FROM jsonb_to_recordset($1::jsonb) AS c(
      kind text, meeting text, source int, "targetMeeting" text, target int, evidence int[],
      observation text, reason text, "fromHash" text, "toHash" text)
    JOIN meetings m ON m.id=c.meeting
    JOIN extraction_runs a ON a.meeting_id=m.id AND a.fingerprint=c."fromHash"
    JOIN extraction_runs b ON b.meeting_id=c."targetMeeting" AND b.fingerprint=c."toHash"
    JOIN items t ON t.meeting_id=b.meeting_id AND t.position=c.target AND t.organization_id=m.organization_id
    LEFT JOIN items s ON s.meeting_id=m.id AND s.position=c.source
    WHERE a.provider='simulated-v1' AND b.provider='simulated-v1'
      AND a.status='completed' AND b.status='completed' AND (s.id IS NOT NULL OR c.kind='UPDATES')
      AND NOT EXISTS (
        SELECT 1 FROM item_relations existing
        WHERE existing.source_meeting_id=m.id AND existing.source_id IS NOT DISTINCT FROM s.id
          AND existing.target_id=t.id AND existing.kind=c.kind
      )
    ON CONFLICT DO NOTHING
  `,
      [this.candidates],
    );
  }
}
