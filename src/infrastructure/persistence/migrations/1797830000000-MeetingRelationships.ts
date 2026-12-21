import type { MigrationInterface, QueryRunner } from 'typeorm';

export class MeetingRelationships1797830000000 implements MigrationInterface {
  async up(db: QueryRunner): Promise<void> {
    await db.query(`
    CREATE TABLE item_relations (
      id varchar PRIMARY KEY DEFAULT gen_random_uuid()::text,
      organization_id varchar NOT NULL,
      source_meeting_id varchar NOT NULL,
      source_id varchar,
      target_id varchar NOT NULL,
      kind varchar NOT NULL CHECK(kind IN ('BLOCKS','RESULTS_FROM','SUPERSEDES','UPDATES')),
      evidence integer[] NOT NULL CHECK(cardinality(evidence)>0),
      observation text,
      reason text,
      FOREIGN KEY (organization_id,source_meeting_id) REFERENCES meetings(organization_id,id) ON DELETE CASCADE,
      FOREIGN KEY (organization_id,source_id) REFERENCES items(organization_id,id) ON DELETE CASCADE,
      FOREIGN KEY (organization_id,target_id) REFERENCES items(organization_id,id) ON DELETE CASCADE,
      CHECK(source_id <> target_id),
      CHECK((source_id IS NULL) = (kind='UPDATES')),
      CHECK((observation IS NOT NULL) = (kind='UPDATES')),
      UNIQUE NULLS NOT DISTINCT (source_meeting_id,source_id,kind,target_id)
    );

    CREATE FUNCTION validate_relation() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM items t JOIN meetings b ON b.id=t.meeting_id
        JOIN meetings a ON a.id=NEW.source_meeting_id
        LEFT JOIN items s ON s.id=NEW.source_id AND s.meeting_id=a.id
        WHERE t.id=NEW.target_id AND CASE NEW.kind
          WHEN 'SUPERSEDES' THEN s.type='decision' AND t.type='decision' AND a.started_at>b.started_at
          WHEN 'RESULTS_FROM' THEN s.type='action' AND t.type='decision' AND a.started_at>=b.started_at
          WHEN 'BLOCKS' THEN s.type='action' AND t.type='action'
          WHEN 'UPDATES' THEN t.type='action' AND a.started_at>b.started_at
        END
      ) OR EXISTS (
        SELECT unnest(NEW.evidence) EXCEPT
        SELECT position FROM transcript_turns WHERE meeting_id=NEW.source_meeting_id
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
    CREATE TRIGGER validate_relation BEFORE INSERT ON item_relations
      FOR EACH ROW EXECUTE FUNCTION validate_relation();

    -- A suggestion has one immutable outcome. Keep its original reason and evidence.
    CREATE TABLE relation_reviews (
      relation_id varchar PRIMARY KEY REFERENCES item_relations(id) ON DELETE CASCADE,
      actor_id varchar NOT NULL REFERENCES users(id),
      accepted boolean NOT NULL,
      reviewed_at timestamptz NOT NULL DEFAULT now()
    );

    -- Coalesce changes into one durable rebuild request for this small corpus.
    CREATE TABLE graph_outbox (
      singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
      version integer NOT NULL DEFAULT 1,
      published integer NOT NULL DEFAULT 0
    );
    INSERT INTO graph_outbox DEFAULT VALUES;
    CREATE FUNCTION schedule_projection() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      UPDATE graph_outbox SET version=version+1;
      RETURN NULL;
    END $$;
    CREATE TRIGGER graph_runs AFTER UPDATE OF status ON extraction_runs
      FOR EACH ROW EXECUTE FUNCTION schedule_projection();
    CREATE TRIGGER graph_items AFTER INSERT OR UPDATE OR DELETE ON items
      FOR EACH ROW EXECUTE FUNCTION schedule_projection();
    CREATE TRIGGER graph_links AFTER INSERT OR UPDATE OR DELETE ON item_relations
      FOR EACH ROW EXECUTE FUNCTION schedule_projection();
    CREATE TRIGGER graph_reviews AFTER INSERT OR DELETE ON relation_reviews
      FOR EACH ROW EXECUTE FUNCTION schedule_projection();

    CREATE VIEW current_relations AS
      SELECT r.*, target.meeting_id AS target_meeting_id,
        r.reason IS NOT NULL AND review.accepted IS NULL AS suggested,
        (source.fields->>'review'='pending' OR target.fields->>'review'='pending') IS TRUE AS pending
      FROM item_relations r
      JOIN items target ON target.id=r.target_id
      LEFT JOIN items source ON source.id=r.source_id
      LEFT JOIN relation_reviews review ON review.relation_id=r.id
      JOIN extraction_runs a ON a.meeting_id=r.source_meeting_id AND a.status='completed'
      JOIN extraction_runs b ON b.meeting_id=target.meeting_id AND b.status='completed'
      WHERE review.accepted IS DISTINCT FROM false
        AND source.fields->>'review' IS DISTINCT FROM 'dismissed'
        AND target.fields->>'review'<>'dismissed';
  `);
  }

  async down(db: QueryRunner): Promise<void> {
    await db.query(`
    DROP VIEW current_relations;
    DROP TRIGGER graph_runs ON extraction_runs;
    DROP TRIGGER graph_items ON items;
    DROP TRIGGER graph_links ON item_relations;
    DROP TRIGGER graph_reviews ON relation_reviews;
    DROP FUNCTION schedule_projection();
    DROP TABLE graph_outbox, relation_reviews, item_relations;
    DROP FUNCTION validate_relation();
  `);
  }
}
