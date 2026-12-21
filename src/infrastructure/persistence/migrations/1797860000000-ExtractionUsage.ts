import type { MigrationInterface, QueryRunner } from 'typeorm';

export class ExtractionUsage1797860000000 implements MigrationInterface {
  async up(db: QueryRunner): Promise<void> {
    await db.query(`
     CREATE TABLE extraction_attempts (
       meeting_id varchar REFERENCES extraction_runs(meeting_id) ON DELETE CASCADE,
       attempt integer NOT NULL,
       provider varchar NOT NULL,
       started_at timestamptz NOT NULL DEFAULT now(),
       updated_at timestamptz NOT NULL DEFAULT now(),
       outcome varchar CHECK(outcome IN ('completed','failed','interrupted')),
       input_tokens integer NOT NULL DEFAULT 0,
       output_tokens integer NOT NULL DEFAULT 0,
       cached_tokens integer NOT NULL DEFAULT 0 CHECK(cached_tokens BETWEEN 0 AND input_tokens),
       reasoning_tokens integer NOT NULL DEFAULT 0 CHECK(reasoning_tokens BETWEEN 0 AND output_tokens),
       PRIMARY KEY(meeting_id,attempt)
     )
   `);
  }

  async down(db: QueryRunner): Promise<void> {
    await db.query('DROP TABLE extraction_attempts');
  }
}
