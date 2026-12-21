import { readFile } from 'node:fs/promises';
import type { MigrationInterface, QueryRunner } from 'typeorm';

export class ActionDeadlines1797850000000 implements MigrationInterface {
  async up(db: QueryRunner): Promise<void> {
    // This migration is tied to the v2 snapshot. Future simulators must use a new file.
    // Match old simulations by transcript fingerprint and candidate position.
    // Reuse every item ID, including those referenced by shares and graph edges.
    const fixtures = await readFile(
      new URL('../../../fixtures/extractions.v2.json', import.meta.url),
      'utf8',
    );
    await db.query(
      `
      CREATE TEMP TABLE deadline_replays ON COMMIT DROP AS
      SELECT run.meeting_id, run.result->'items' AS original, fixture.value->'items' AS candidates
      FROM extraction_runs run JOIN jsonb_each($1::jsonb) fixture ON fixture.key=run.meeting_id
      JOIN meetings m ON m.id=run.meeting_id AND m.started_at=(fixture.value->>'startedAt')::timestamptz
      WHERE run.provider='simulated-v1' AND run.status='completed'
        AND run.fingerprint=fixture.value->>'fingerprint'
        AND jsonb_array_length(run.result->'items')=jsonb_array_length(fixture.value->'items')
        AND NOT EXISTS (
          SELECT 1 FROM jsonb_array_elements(run.result->'items') WITH ORDINALITY AS c(item,pos)
          WHERE c.item->>'type' IS DISTINCT FROM fixture.value->'items'->(c.pos::int - 1)->>'type'
            OR c.item->'evidence' IS DISTINCT FROM fixture.value->'items'->(c.pos::int - 1)->'evidence'
        )
    `,
      [fixtures],
    );

    await db.query(`
      ALTER TABLE items ADD COLUMN summary text, ADD COLUMN review varchar,
        ADD COLUMN assignees text[] NOT NULL DEFAULT '{}', ADD COLUMN deadline timestamptz;

      -- Apply the same conversion to both sides of each revision. Never infer a
      -- deadline from arbitrary prose or undo an explicit clear by a reviewer.
      CREATE FUNCTION pg_temp.convert_item_fields(f jsonb, kind varchar, original jsonb, candidate jsonb)
      RETURNS jsonb LANGUAGE sql AS $$
        WITH resolved AS (
          SELECT CASE
            WHEN kind='decision' THEN NULL
            WHEN candidate IS NOT NULL AND f->>'timing' IS NOT DISTINCT FROM original->>'timing'
              THEN candidate->>'deadline'
            WHEN f->>'timing' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
              AND pg_input_is_valid(f->>'timing','date') THEN (f->>'timing') || 'T23:59'
            WHEN f->>'timing' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}$'
              AND pg_input_is_valid(f->>'timing','timestamp') THEN f->>'timing'
          END AS deadline
        )
        SELECT jsonb_build_object(
          'summary', concat_ws(' ',
            CASE WHEN f->>'summary'=original->>'summary' THEN candidate->>'summary'
              ELSE f->>'summary' END,
            CASE WHEN deadline IS NULL AND f->>'timing' IS DISTINCT FROM original->>'timing'
              THEN f->>'timing' END),
          'assignees', f->'assignees', 'review', f->'review', 'deadline',deadline)
        FROM resolved
      $$;

      CREATE TEMP VIEW item_conversion AS
        SELECT i.id, i.type, r.original->(i.position-1) AS original,
          r.candidates->(i.position-1) AS candidate
        FROM items i LEFT JOIN deadline_replays r ON r.meeting_id=i.meeting_id;

      UPDATE item_revisions r SET
        previous_fields=pg_temp.convert_item_fields(r.previous_fields,c.type,c.original,c.candidate),
        next_fields=pg_temp.convert_item_fields(r.next_fields,c.type,c.original,c.candidate)
      FROM item_conversion c WHERE c.id=r.item_id;
      UPDATE items i SET fields=pg_temp.convert_item_fields(i.fields,c.type,c.original,c.candidate)
      FROM item_conversion c WHERE c.id=i.id;
      DROP VIEW item_conversion;
      DROP FUNCTION pg_temp.convert_item_fields;

      UPDATE items SET summary=fields->>'summary', review=fields->>'review',
        assignees=ARRAY(SELECT jsonb_array_elements_text(fields->'assignees')),
        deadline=(fields->>'deadline')::timestamp AT TIME ZONE 'Europe/Paris';
      ALTER TABLE items ALTER COLUMN summary SET NOT NULL, ALTER COLUMN review SET NOT NULL,
        ADD CHECK (length(btrim(summary)) > 0),
        ADD CHECK (review IN ('pending','confirmed','dismissed')),
        ADD CONSTRAINT item_assignments CHECK (
          (type='decision' AND deadline IS NULL AND cardinality(assignees)=0 AND cardinality(assignee_ids)=0)
          OR (type='action' AND (review<>'confirmed' OR cardinality(assignees)>0))
        );

      ${this.views(false)}
      ALTER TABLE items DROP COLUMN fields;
      ${this.materialize(false)}

      UPDATE extraction_runs run SET provider='simulated-v2',
        result=jsonb_set(run.result,'{items}',r.candidates)
      FROM deadline_replays r WHERE run.meeting_id=r.meeting_id;
    `);
  }

  async down(db: QueryRunner): Promise<void> {
    await db.query(`
      ALTER TABLE items ADD COLUMN fields jsonb;
      UPDATE items SET fields=jsonb_build_object('summary',summary,'review',review,
        'assignees',assignees,'condition',NULL,
        'timing',to_char(deadline AT TIME ZONE 'Europe/Paris','YYYY-MM-DD"T"HH24:MI'));
      ALTER TABLE items ALTER COLUMN fields SET NOT NULL;
      UPDATE item_revisions SET
        previous_fields=(previous_fields-'deadline') || jsonb_build_object('timing',previous_fields->'deadline','condition',NULL),
        next_fields=(next_fields-'deadline') || jsonb_build_object('timing',next_fields->'deadline','condition',NULL);
      ${this.views(true)}
      ${this.materialize(true)}
      ALTER TABLE items DROP COLUMN summary, DROP COLUMN review, DROP COLUMN assignees, DROP COLUMN deadline;
    `);
  }

  private materialize(legacy: boolean): string {
    const columns = legacy ? 'fields' : 'summary, review, assignees, deadline';
    const review =
      "CASE WHEN c.item->>'reviewReason' IS NULL THEN 'confirmed' ELSE 'pending' END";
    const values = legacy
      ? `jsonb_build_object('summary',c.item->'summary','timing',c.item->'timing',
      'condition',c.item->'condition','assignees',c.item->'assignees','review',${review})`
      : `c.item->>'summary', ${review}, ARRAY(SELECT jsonb_array_elements_text(c.item->'assignees')),
         (c.item->>'deadline')::timestamp AT TIME ZONE 'Europe/Paris'`;
    return `
      CREATE OR REPLACE FUNCTION materialize_items() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        INSERT INTO items(organization_id,meeting_id,position,type,${columns},assignee_ids)
        SELECT m.organization_id,m.id,c.position,c.item->>'type',${values},
          ARRAY(
            SELECT min(u.id) FROM users u
            JOIN meeting_participants p ON p.user_id=u.id AND p.meeting_id=m.id
            WHERE u.organization_id=m.organization_id AND (c.item->'assignees') ? u.name
            GROUP BY u.name HAVING count(*)=1
          )
        FROM meetings m CROSS JOIN LATERAL
          jsonb_array_elements(NEW.result->'items') WITH ORDINALITY AS c(item,position)
        WHERE m.id=NEW.meeting_id
        ON CONFLICT(meeting_id,position) DO NOTHING;
        RETURN NEW;
      END $$;`;
  }

  private views(legacy: boolean): string {
    const review = legacy ? "fields->>'review'" : 'review';
    const summary = legacy ? "fields->>'summary'" : 'summary';
    return `
      CREATE OR REPLACE VIEW reviewed_relations AS
        SELECT r.id, r.organization_id, r.source_meeting_id, r.source_id, r.target_id, r.kind,
          r.evidence, r.observation, r.reason, target.meeting_id AS target_meeting_id,
          r.reason IS NOT NULL AND review.accepted IS NULL AS suggested,
          (source.${review}='pending' OR target.${review}='pending') IS TRUE AS pending
        FROM item_relations r
        JOIN items target ON target.id=r.target_id
        LEFT JOIN items source ON source.id=r.source_id
        LEFT JOIN relation_reviews review ON review.relation_id=r.id
        JOIN extraction_runs a ON a.meeting_id=r.source_meeting_id AND a.status='completed'
        JOIN extraction_runs b ON b.meeting_id=target.meeting_id AND b.status='completed'
        WHERE review.accepted IS DISTINCT FROM false
          AND source.${review} IS DISTINCT FROM 'dismissed'
          AND target.${review}<>'dismissed';
      CREATE OR REPLACE VIEW visible_action_context AS
        SELECT r.*, a.user_id, s.version AS source_version, s.${summary} AS source_summary
        FROM current_relations r
        JOIN meeting_readers a ON a.meeting_id=r.source_meeting_id
        JOIN meeting_readers b ON b.meeting_id=r.target_meeting_id AND b.user_id=a.user_id
        LEFT JOIN items s ON s.id=r.source_id
        WHERE NOT r.suggested AND NOT r.pending AND r.target_status='open'
          AND ((r.kind='BLOCKS' AND r.source_status='open') OR
               (r.kind='UPDATES' AND r.proposed_status IS NOT NULL));`;
  }
}
