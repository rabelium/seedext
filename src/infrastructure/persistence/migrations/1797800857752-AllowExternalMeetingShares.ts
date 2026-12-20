import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AllowExternalMeetingShares1797800857752 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE meeting_shares
        DROP CONSTRAINT "FK_e475cda7260301b71a1daf371c3",
        ADD CONSTRAINT fk_meeting_shares_recipient FOREIGN KEY (user_id) REFERENCES users(id)
    `);

    // Restore the only fixture grant skipped by the old importer on existing databases.
    // New databases load it from the fixtures. Re-seeding never restores revoked grants.
    await queryRunner.query(`
      INSERT INTO meeting_shares (organization_id, meeting_id, user_id)
      SELECT m.organization_id, m.id, u.id
      FROM meetings m
      JOIN users u ON u.id = 'u-103' AND u.organization_id = 'org-tilleul'
      WHERE m.id = 'm-010' AND m.organization_id = 'org-trois-rivieres'
      ON CONFLICT DO NOTHING
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DELETE FROM meeting_shares
      WHERE organization_id = 'org-trois-rivieres' AND meeting_id = 'm-010' AND user_id = 'u-103'
    `);
    // Other external grants must be resolved explicitly before reverting.
    await queryRunner.query(`
      ALTER TABLE meeting_shares
        DROP CONSTRAINT fk_meeting_shares_recipient,
        ADD CONSTRAINT "FK_e475cda7260301b71a1daf371c3"
          FOREIGN KEY (organization_id, user_id) REFERENCES users(organization_id, id)
    `);
  }
}
