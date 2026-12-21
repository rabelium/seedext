import { Inject, Injectable, Logger } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { InjectDataSource } from '@nestjs/typeorm';
import type { DataSource } from 'typeorm';
import { extractionConfig, persistenceConfig } from '../configuration';
import {
  ExtractionRun,
  Meeting,
  MeetingParticipant,
  MeetingShare,
  Organization,
  TranscriptTurn,
  User,
} from './entities';
import { DemoSnapshotHelper, FixtureHelper } from './helpers';

@Injectable()
export class PersistenceService {
  private readonly logger = new Logger(PersistenceService.name);

  constructor(
    @InjectDataSource() private readonly source: DataSource,
    @Inject(persistenceConfig.KEY)
    private readonly config: ConfigType<typeof persistenceConfig>,
    @Inject(extractionConfig.KEY)
    private readonly extraction: ConfigType<typeof extractionConfig>,
  ) {}

  async ping(): Promise<void> {
    await this.source.query('SELECT 1');
  }

  async bootstrap(): Promise<void> {
    if (!this.config.bootstrap) return;
    await this.migrate();
    await this.seed();
  }

  private async migrate(): Promise<void> {
    await this.source.runMigrations();
  }

  private async seed(): Promise<void> {
    const directory = new URL('../../fixtures/', import.meta.url);
    const fixtures = await FixtureHelper.load(directory);
    const demo =
      this.extraction.provider === 'demo'
        ? await DemoSnapshotHelper.load(directory, fixtures.meetings)
        : undefined;
    const inserted = await this.source.transaction(async (db) => {
      await db
        .createQueryBuilder()
        .insert()
        .into(Organization)
        .values(fixtures.organizations)
        .orIgnore()
        .execute();
      await db
        .createQueryBuilder()
        .insert()
        .into(User)
        .values(fixtures.users)
        .orIgnore()
        .execute();

      let count = 0;
      for (const record of fixtures.meetings) {
        const { meeting, participants, shares, turns } = record;
        const result = await db
          .createQueryBuilder()
          .insert()
          .into(Meeting)
          .values(meeting)
          .orIgnore()
          .returning('id')
          .execute();

        // Leave existing meetings and revoked shares untouched on a re-run.
        if (!result.raw.length) continue;
        if (participants.length)
          await db.insert(MeetingParticipant, participants);
        if (shares.length) await db.insert(MeetingShare, shares);
        if (turns.length) await db.insert(TranscriptTurn, turns);
        if (!demo) await db.insert(ExtractionRun, { meetingId: meeting.id });
        count++;
      }
      if (demo && count) {
        // A cross-meeting snapshot must never attach to unrelated existing items.
        if (count !== fixtures.meetings.length)
          throw new Error('The demo snapshot requires a fresh database');
        await DemoSnapshotHelper.restore(db, demo);
      }
      return count;
    });
    this.logger.log(
      `Inserted ${inserted} of ${fixtures.meetings.length} meetings with transcript turns.`,
    );
  }

  async execute(command: string): Promise<boolean | void> {
    switch (command) {
      case 'db:migrate':
        return this.migrate();
      case 'db:seed':
        return this.seed();
      case 'db:status':
        return this.source.showMigrations();
      case 'db:revert':
        return this.source.undoLastMigration();
      default:
        throw new Error(`Unknown database command: ${command}`);
    }
  }
}
