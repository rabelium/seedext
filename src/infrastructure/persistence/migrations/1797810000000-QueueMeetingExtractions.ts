import type { MigrationInterface, QueryRunner } from 'typeorm';

export class QueueMeetingExtractions1797810000000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE extraction_runs (
        meeting_id varchar PRIMARY KEY REFERENCES meetings(id) ON DELETE CASCADE,
        status varchar NOT NULL DEFAULT 'queued'
          CHECK (status IN ('queued', 'processing', 'completed', 'failed')),
        attempt integer NOT NULL DEFAULT 0,
        provider varchar,
        fingerprint varchar,
        started_at timestamptz,
        finished_at timestamptz,
        result jsonb,
        CHECK ((status = 'completed') = (result IS NOT NULL))
      )
    `);
    // Existing installations already have transcripts. Each source is immutable.
    await queryRunner.query(`
      INSERT INTO extraction_runs (meeting_id) SELECT id FROM meetings
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE extraction_runs');
  }
}
