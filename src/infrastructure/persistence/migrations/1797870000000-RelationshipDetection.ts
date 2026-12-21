import type { MigrationInterface, QueryRunner } from 'typeorm';

export class RelationshipDetection1797870000000 implements MigrationInterface {
  async up(db: QueryRunner): Promise<void> {
    await db.query(`
      ALTER TABLE extraction_attempts DROP CONSTRAINT extraction_attempts_pkey,
        ADD COLUMN stage varchar NOT NULL DEFAULT 'items' CHECK(stage IN ('items','relationships')),
        ADD PRIMARY KEY(meeting_id,stage,attempt);
      ALTER TABLE extraction_runs ADD COLUMN relationship_attempt integer NOT NULL DEFAULT 0,
        ADD COLUMN relationship_status varchar NOT NULL DEFAULT 'queued'
          CHECK(relationship_status IN ('queued','processing','completed','failed'));
      ALTER TABLE item_relations ADD COLUMN detected_in varchar;
      ${this.validation(true)}
      `);
  }

  async down(db: QueryRunner): Promise<void> {
    await db.query(`
      ${this.validation(false)}
      ALTER TABLE item_relations DROP COLUMN detected_in;
      ALTER TABLE extraction_runs DROP COLUMN relationship_attempt, DROP COLUMN relationship_status;
      DELETE FROM extraction_attempts WHERE stage='relationships';
      ALTER TABLE extraction_attempts DROP CONSTRAINT extraction_attempts_pkey,
        DROP COLUMN stage, ADD PRIMARY KEY(meeting_id,attempt);
      `);
  }

  // A later meeting may cite a prerequisite from an earlier meeting. The
  // dependency still points from prerequisite to dependent, but the cited
  // turns belong to the meeting where the dependency was reported.
  private validation(detected: boolean): string {
    return `
    CREATE OR REPLACE FUNCTION validate_relation() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM items t JOIN meetings b ON b.id=t.meeting_id
        JOIN meetings a ON a.id=NEW.source_meeting_id
        LEFT JOIN items s ON s.id=NEW.source_id AND s.meeting_id=a.id
        WHERE t.id=NEW.target_id
          ${detected ? "AND (NEW.detected_in IS NULL OR NEW.detected_in=a.id OR (NEW.kind='BLOCKS' AND NEW.detected_in=b.id))" : ''}
          AND CASE NEW.kind
          WHEN 'SUPERSEDES' THEN s.type='decision' AND t.type='decision' AND a.started_at>b.started_at
          WHEN 'RESULTS_FROM' THEN s.type='action' AND t.type='decision' AND a.started_at>=b.started_at
          WHEN 'BLOCKS' THEN s.type='action' AND t.type='action'
          WHEN 'UPDATES' THEN t.type='action' AND a.started_at>b.started_at
        END
      ) OR EXISTS (
        SELECT unnest(NEW.evidence) EXCEPT
        SELECT position FROM transcript_turns WHERE meeting_id=${detected ? 'coalesce(NEW.detected_in,NEW.source_meeting_id)' : 'NEW.source_meeting_id'}
      ) THEN RAISE EXCEPTION 'Invalid relationship or evidence'; END IF;

      -- Only prerequisite chains can cycle. Supersession strictly decreases in time.
      IF NEW.kind='BLOCKS' THEN
        PERFORM pg_advisory_xact_lock(hashtext(NEW.organization_id));
        IF EXISTS (
          WITH RECURSIVE blocked(id) AS (
            SELECT NEW.target_id
            UNION SELECT r.target_id FROM blocked b JOIN item_relations r ON r.source_id=b.id
              WHERE r.kind='BLOCKS'
          ) SELECT 1 FROM blocked WHERE id=NEW.source_id
        ) THEN RAISE EXCEPTION 'Cyclic prerequisite'; END IF;
      END IF;
      RETURN NEW;
    END $$;
`;
  }
}
