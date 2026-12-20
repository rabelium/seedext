import { MigrationInterface, QueryRunner } from 'typeorm';

export class InitialMeetings1797792359544 implements MigrationInterface {
  name = 'InitialMeetings1797792359544';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            CREATE TABLE "organizations" (
                "id" character varying NOT NULL,
                "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "name" character varying NOT NULL,
                "sector" character varying NOT NULL,
                CONSTRAINT "PK_6b031fcd0863e3f6b44230163f9" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE TYPE "public"."users_role_enum" AS ENUM('admin', 'member')
        `);
    await queryRunner.query(`
            CREATE TABLE "users" (
                "id" character varying NOT NULL,
                "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "organization_id" character varying NOT NULL,
                "name" character varying NOT NULL,
                "email" character varying NOT NULL,
                "title" character varying NOT NULL,
                "role" "public"."users_role_enum" NOT NULL,
                CONSTRAINT "UQ_97672ac88f789774dd47f7c8be3" UNIQUE ("email"),
                CONSTRAINT "UQ_d44e049baf1987168ad1b16c945" UNIQUE ("organization_id", "id"),
                CONSTRAINT "PK_a3ffb1c0c8416b9fc6f907b7433" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE TYPE "public"."meetings_source_enum" AS ENUM('assistant', 'import')
        `);
    await queryRunner.query(`
            CREATE TABLE "meetings" (
                "id" character varying NOT NULL,
                "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "organization_id" character varying NOT NULL,
                "owner_id" character varying NOT NULL,
                "title" character varying NOT NULL,
                "started_at" TIMESTAMP WITH TIME ZONE NOT NULL,
                "duration_minutes" integer NOT NULL,
                "languages" text array NOT NULL,
                "source" "public"."meetings_source_enum" NOT NULL,
                "external_participants" jsonb NOT NULL DEFAULT '[]'::jsonb,
                CONSTRAINT "UQ_383f0e3e570ae14d52c11c4fe43" UNIQUE ("organization_id", "id"),
                CONSTRAINT "CHK_befe51e3715d14872e25f4676e" CHECK (jsonb_typeof(external_participants) = 'array'),
                CONSTRAINT "CHK_5c7ce4400c50cf6a5f7f6fab2e" CHECK (duration_minutes > 0),
                CONSTRAINT "PK_aa73be861afa77eb4ed31f3ed57" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE TABLE "meeting_participants" (
                "organization_id" character varying NOT NULL,
                "meeting_id" character varying NOT NULL,
                "user_id" character varying NOT NULL,
                CONSTRAINT "PK_1bb0b6aa22bca1e77bfcafb6c38" PRIMARY KEY ("meeting_id", "user_id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_4743681bb404d50f8000e2a822" ON "meeting_participants" ("user_id")
        `);
    await queryRunner.query(`
            CREATE TABLE "meeting_shares" (
                "organization_id" character varying NOT NULL,
                "meeting_id" character varying NOT NULL,
                "user_id" character varying NOT NULL,
                CONSTRAINT "PK_f5cd59aa03e36ab8893e9daf072" PRIMARY KEY ("meeting_id", "user_id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_3deb90c619051444c7f808cba7" ON "meeting_shares" ("user_id")
        `);
    await queryRunner.query(`
            CREATE TABLE "transcript_turns" (
                "organization_id" character varying NOT NULL,
                "meeting_id" character varying NOT NULL,
                "position" integer NOT NULL,
                "speaker" text NOT NULL,
                "start_ms" integer NOT NULL,
                "end_ms" integer NOT NULL,
                "text" text NOT NULL,
                CONSTRAINT "ck_transcript_turns_position" CHECK (position > 0),
                CONSTRAINT "ck_transcript_turns_timing" CHECK (start_ms >= 0 AND end_ms >= start_ms),
                CONSTRAINT "pk_transcript_turns" PRIMARY KEY ("meeting_id", "position")
            )
        `);
    await queryRunner.query(`
            ALTER TABLE "users"
            ADD CONSTRAINT "FK_21a659804ed7bf61eb91688dea7" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE NO ACTION ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "meetings"
            ADD CONSTRAINT "FK_6679a85ec5bc737351c45b68c09" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE NO ACTION ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "meetings"
            ADD CONSTRAINT "FK_851105fd7efe86538f7385a2b4c" FOREIGN KEY ("organization_id", "owner_id") REFERENCES "users"("organization_id", "id") ON DELETE NO ACTION ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "meeting_participants"
            ADD CONSTRAINT "FK_01434f37758fd1744d7f6a3c2ee" FOREIGN KEY ("organization_id", "user_id") REFERENCES "users"("organization_id", "id") ON DELETE NO ACTION ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "meeting_participants"
            ADD CONSTRAINT "FK_ed0c40dfe4574df3f092bdf0343" FOREIGN KEY ("organization_id", "meeting_id") REFERENCES "meetings"("organization_id", "id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "meeting_shares"
            ADD CONSTRAINT "FK_e475cda7260301b71a1daf371c3" FOREIGN KEY ("organization_id", "user_id") REFERENCES "users"("organization_id", "id") ON DELETE NO ACTION ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "meeting_shares"
            ADD CONSTRAINT "FK_58e43adc38ff7c9296eb857bf58" FOREIGN KEY ("organization_id", "meeting_id") REFERENCES "meetings"("organization_id", "id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "transcript_turns"
            ADD CONSTRAINT "fk_transcript_turns_meeting" FOREIGN KEY ("organization_id", "meeting_id") REFERENCES "meetings"("organization_id", "id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            ALTER TABLE "transcript_turns" DROP CONSTRAINT "fk_transcript_turns_meeting"
        `);
    await queryRunner.query(`
            ALTER TABLE "meeting_shares" DROP CONSTRAINT "FK_58e43adc38ff7c9296eb857bf58"
        `);
    await queryRunner.query(`
            ALTER TABLE "meeting_shares" DROP CONSTRAINT "FK_e475cda7260301b71a1daf371c3"
        `);
    await queryRunner.query(`
            ALTER TABLE "meeting_participants" DROP CONSTRAINT "FK_ed0c40dfe4574df3f092bdf0343"
        `);
    await queryRunner.query(`
            ALTER TABLE "meeting_participants" DROP CONSTRAINT "FK_01434f37758fd1744d7f6a3c2ee"
        `);
    await queryRunner.query(`
            ALTER TABLE "meetings" DROP CONSTRAINT "FK_851105fd7efe86538f7385a2b4c"
        `);
    await queryRunner.query(`
            ALTER TABLE "meetings" DROP CONSTRAINT "FK_6679a85ec5bc737351c45b68c09"
        `);
    await queryRunner.query(`
            ALTER TABLE "users" DROP CONSTRAINT "FK_21a659804ed7bf61eb91688dea7"
        `);
    await queryRunner.query(`
            DROP TABLE "transcript_turns"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."IDX_3deb90c619051444c7f808cba7"
        `);
    await queryRunner.query(`
            DROP TABLE "meeting_shares"
        `);
    await queryRunner.query(`
            DROP INDEX "public"."IDX_4743681bb404d50f8000e2a822"
        `);
    await queryRunner.query(`
            DROP TABLE "meeting_participants"
        `);
    await queryRunner.query(`
            DROP TABLE "meetings"
        `);
    await queryRunner.query(`
            DROP TYPE "public"."meetings_source_enum"
        `);
    await queryRunner.query(`
            DROP TABLE "users"
        `);
    await queryRunner.query(`
            DROP TYPE "public"."users_role_enum"
        `);
    await queryRunner.query(`
            DROP TABLE "organizations"
        `);
  }
}
