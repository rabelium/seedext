import type { MigrationInterface, QueryRunner } from 'typeorm';

export class ReviewItems1797820000000 implements MigrationInterface {
  async up(db: QueryRunner): Promise<void> {
    await db.query(`
    CREATE VIEW meeting_readers AS
    SELECT meeting_id,user_id,bool_or(participant) AS participant,bool_or(shared) AS shared
    FROM (
      SELECT id AS meeting_id,owner_id AS user_id,false AS participant,false AS shared FROM meetings
      UNION ALL SELECT meeting_id,user_id,true,false FROM meeting_participants
      UNION ALL SELECT meeting_id,user_id,false,true FROM meeting_shares
    ) grants GROUP BY meeting_id,user_id;

    CREATE TABLE items (
      id varchar PRIMARY KEY DEFAULT gen_random_uuid()::text,
      organization_id varchar NOT NULL,
      meeting_id varchar NOT NULL REFERENCES extraction_runs(meeting_id) ON DELETE CASCADE,
      position integer NOT NULL CHECK(position > 0),
      type varchar NOT NULL CHECK(type IN ('action','decision')),
      fields jsonb NOT NULL,
      assignee_ids varchar[] NOT NULL DEFAULT '{}',
      version integer NOT NULL DEFAULT 1,
      UNIQUE(meeting_id,position),
      UNIQUE(organization_id,id),
      FOREIGN KEY (organization_id,meeting_id) REFERENCES meetings(organization_id,id) ON DELETE CASCADE
    );

    CREATE TABLE item_revisions (
      item_id varchar NOT NULL REFERENCES items(id) ON DELETE CASCADE,
      version integer NOT NULL,
      actor_id varchar NOT NULL REFERENCES users(id),
      changed_at timestamptz NOT NULL DEFAULT now(),
      previous_fields jsonb NOT NULL,
      next_fields jsonb NOT NULL,
      PRIMARY KEY (item_id,version)
    );

    CREATE TABLE item_shares (
      organization_id varchar NOT NULL,
      item_id varchar NOT NULL,
      recipient_id varchar NOT NULL,
      grantor_id varchar NOT NULL,
      granted_at timestamptz NOT NULL DEFAULT now(),
      revoked_at timestamptz,
      PRIMARY KEY(item_id,recipient_id),
      CHECK (recipient_id <> grantor_id),
      FOREIGN KEY (organization_id,item_id) REFERENCES items(organization_id,id) ON DELETE CASCADE,
      FOREIGN KEY (organization_id,recipient_id) REFERENCES users(organization_id,id),
      FOREIGN KEY (organization_id,grantor_id) REFERENCES users(organization_id,id)
    );
    CREATE INDEX item_shares_recipient ON item_shares(recipient_id) WHERE revoked_at IS NULL;

    -- Keep the original result intact. An interrupted or repeated extraction
    -- must never replace a human correction or change a shared item's ID.
    CREATE FUNCTION materialize_items() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      INSERT INTO items(organization_id,meeting_id,position,type,fields,assignee_ids)
      SELECT m.organization_id,m.id,c.position,c.item->>'type',
        jsonb_build_object('summary',c.item->'summary','timing',c.item->'timing',
          'condition',c.item->'condition','assignees',c.item->'assignees',
          'review',CASE WHEN c.item->>'reviewReason' IS NULL THEN 'confirmed' ELSE 'pending' END),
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
    END $$;
    CREATE TRIGGER extraction_items AFTER INSERT OR UPDATE OF result ON extraction_runs
      FOR EACH ROW WHEN (NEW.status='completed') EXECUTE FUNCTION materialize_items();
    UPDATE extraction_runs SET result=result WHERE status='completed';
  `);
  }
  async down(db: QueryRunner): Promise<void> {
    await db.query(`
    DROP TRIGGER extraction_items ON extraction_runs;
    DROP FUNCTION materialize_items();
    DROP TABLE item_shares,item_revisions,items;
    DROP VIEW meeting_readers;
  `);
  }
}
