import type { MigrationInterface, QueryRunner } from 'typeorm';

export class ActionStatus1797840000000 implements MigrationInterface {
  async up(db: QueryRunner): Promise<void> {
    await db.query(`
      ALTER TABLE items ADD COLUMN work_status varchar, ADD COLUMN status_changed_at timestamptz;
      UPDATE items SET work_status='open' WHERE type='action';
      CREATE FUNCTION initialize_action() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        NEW.work_status := 'open';
        RETURN NEW;
      END $$;
      CREATE TRIGGER initialize_action BEFORE INSERT ON items
        FOR EACH ROW WHEN (NEW.type='action') EXECUTE FUNCTION initialize_action();
      ALTER TABLE items ADD CONSTRAINT action_status CHECK (
        (type='decision' AND work_status IS NULL AND status_changed_at IS NULL) OR
        (type='action' AND work_status IS NOT NULL AND work_status IN ('open','completed','cancelled')
         AND (work_status='open' OR status_changed_at IS NOT NULL))
      );
      ALTER TABLE item_revisions ADD COLUMN transition jsonb;
      ALTER TABLE item_relations ADD COLUMN proposed_status varchar
        CHECK (kind='UPDATES' AND proposed_status IN ('completed','cancelled') OR proposed_status IS NULL);

      -- A cancellation can require dismissing a previously accepted dependency.
      -- Keep the original acceptance and the subsequent dismissal immutable.
      ALTER TABLE relation_reviews DROP CONSTRAINT relation_reviews_pkey,
        ADD PRIMARY KEY (relation_id,accepted);
      ALTER VIEW current_relations RENAME TO reviewed_relations;
      CREATE VIEW current_relations AS
        SELECT r.*, source.work_status AS source_status,target.work_status AS target_status,
          r.kind='BLOCKS' AND source.work_status='cancelled' AS cancelled, link.proposed_status
        FROM reviewed_relations r
        JOIN item_relations link ON link.id=r.id
        JOIN items target ON target.id=r.target_id
        LEFT JOIN items source ON source.id=r.source_id
        WHERE NOT EXISTS (SELECT 1 FROM relation_reviews WHERE relation_id=r.id AND NOT accepted);

      -- Never infer a blocker or progress report from an item-only grant.
      CREATE VIEW visible_action_context AS
        SELECT r.*, a.user_id, s.version AS source_version, s.fields->>'summary' AS source_summary
        FROM current_relations r
        JOIN meeting_readers a ON a.meeting_id=r.source_meeting_id
        JOIN meeting_readers b ON b.meeting_id=r.target_meeting_id AND b.user_id=a.user_id
        LEFT JOIN items s ON s.id=r.source_id
        WHERE NOT r.suggested AND NOT r.pending AND r.target_status='open'
          AND ((r.kind='BLOCKS' AND r.source_status='open') OR
               (r.kind='UPDATES' AND r.proposed_status IS NOT NULL));
    `);
  }

  async down(db: QueryRunner): Promise<void> {
    await db.query(`
      DROP VIEW visible_action_context, current_relations;
      ALTER VIEW reviewed_relations RENAME TO current_relations;
      DELETE FROM relation_reviews a USING relation_reviews d
        WHERE a.relation_id=d.relation_id AND a.accepted AND NOT d.accepted;
      ALTER TABLE relation_reviews DROP CONSTRAINT relation_reviews_pkey,
        ADD PRIMARY KEY (relation_id);
      ALTER TABLE item_relations DROP COLUMN proposed_status;
      DELETE FROM item_revisions WHERE transition IS NOT NULL;
      ALTER TABLE item_revisions DROP COLUMN transition;
      DROP TRIGGER initialize_action ON items;
      DROP FUNCTION initialize_action();
      ALTER TABLE items DROP COLUMN work_status,DROP COLUMN status_changed_at;
      UPDATE graph_outbox SET version=version+1;
    `);
  }
}
