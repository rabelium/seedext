import { Inject, Injectable } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { InjectDataSource } from '@nestjs/typeorm';
import { QueryHandler } from '@rabelium/cqrs';
import type { DataSource, SelectQueryBuilder } from 'typeorm';
import { extractionConfig } from '../../configuration';
import { ItemService } from '../services';
import {
  ExtractionRun,
  Item,
  Meeting,
  Organization,
  TranscriptTurn,
  User,
} from '../entities';
import type {
  ExtractionRow,
  MeetingRequest,
  DirectoryRow,
  MeetingRow,
  TranscriptTurnRow,
} from '../types';

@Injectable()
export class WorkspaceQueryHandler {
  constructor(
    @InjectDataSource() private readonly source: DataSource,
    private readonly items: ItemService,
    @Inject(extractionConfig.KEY)
    private readonly extractionSettings: ConfigType<typeof extractionConfig>,
  ) {}

  private get configured(): boolean {
    return (
      this.extractionSettings.provider === 'codex' ||
      (this.extractionSettings.provider === 'openai' &&
        Boolean(this.extractionSettings.apiKey))
    );
  }

  @QueryHandler('store.organizations.list.v1')
  organizations(): Promise<DirectoryRow[]> {
    return this.source
      .getRepository(Organization)
      .createQueryBuilder('organization')
      .select('organization.id', 'id')
      .addSelect('organization.name', 'name')
      .orderBy('organization.name')
      .getRawMany<DirectoryRow>();
  }

  @QueryHandler('store.users.list.v1')
  users({
    organizationId,
  }: {
    organizationId: string;
  }): Promise<DirectoryRow[]> {
    return this.source
      .getRepository(User)
      .createQueryBuilder('member')
      .select('member.id', 'id')
      .addSelect('member.name', 'name')
      .where('member.organizationId = :organizationId', { organizationId })
      .orderBy('member.id')
      .getRawMany<DirectoryRow>();
  }

  @QueryHandler('store.meetings.visible.v1')
  async meetings({
    organizationId,
    userId,
  }: {
    organizationId: string;
    userId: string;
  }): Promise<MeetingRow<string>[] | null> {
    const visible = await this.visibleMeetings(organizationId, userId);
    if (!visible) return null;
    const rows = await visible
      .innerJoin(
        User,
        'owner',
        'owner.organizationId = meeting.organizationId AND owner.id = meeting.ownerId',
      )
      .innerJoin(
        Organization,
        'organization',
        'organization.id = meeting.organizationId',
      )
      .leftJoin(ExtractionRun, 'run', 'run.meetingId = meeting.id')
      .leftJoin(
        (qb) =>
          qb
            .from(Item, 'item')
            .select('item.meetingId', 'meeting_id')
            .addSelect(
              "count(*) FILTER (WHERE item.type = 'action')::int",
              'actions',
            )
            .addSelect(
              "count(*) FILTER (WHERE item.type = 'decision')::int",
              'decisions',
            )
            .groupBy('item.meetingId'),
        'counts',
        "counts.meeting_id = meeting.id AND run.status = 'completed'",
      )
      .select('meeting.id', 'id')
      .addSelect(
        this.configured
          ? "COALESCE(run.status IN ('queued', 'processing'), false)"
          : 'false',
        'isExtracting',
      )
      .addSelect('COALESCE(counts.actions, 0)', 'actionCount')
      .addSelect('COALESCE(counts.decisions, 0)', 'decisionCount')
      .addSelect('meeting.organizationId', 'organizationId')
      .addSelect('organization.name', 'organizationName')
      .addSelect('meeting.title', 'title')
      .addSelect('meeting.ownerId', 'ownerId')
      .addSelect('owner.name', 'ownerName')
      .addSelect('meeting.startedAt', 'startedAt')
      .addSelect('meeting.durationMinutes', 'durationMinutes')
      .addSelect('reader.participant', 'isParticipant')
      .addSelect('reader.shared', 'isShared')
      .orderBy('meeting.startedAt', 'DESC')
      .addOrderBy('meeting.id')
      .getRawMany<MeetingRow>();
    return rows.map((row) => ({
      ...row,
      startedAt: row.startedAt.toISOString(),
    }));
  }

  @QueryHandler('store.meetings.transcript.v1')
  async transcript({
    organizationId,
    userId,
    meetingId,
  }: MeetingRequest): Promise<TranscriptTurnRow[] | null> {
    const visible = await this.visibleMeetings(organizationId, userId);
    if (!visible) return null;
    const turns = await visible
      .andWhere('meeting.id = :meetingId', { meetingId })
      .leftJoin(
        TranscriptTurn,
        'turn',
        'turn.organizationId = meeting.organizationId AND turn.meetingId = meeting.id',
      )
      .select('turn.position', 'position')
      .addSelect('turn.speaker', 'speaker')
      .addSelect('turn.startMs', 'startMs')
      .addSelect('turn.endMs', 'endMs')
      .addSelect('turn.text', 'text')
      .orderBy('turn.position')
      .getRawMany<TranscriptTurnRow | { position: null }>();

    // A visible meeting without turns still produces one row through the left join.
    if (!turns.length) return null;
    return turns.filter((turn) => turn.position !== null);
  }

  @QueryHandler('store.extraction.get.v1')
  async extraction({
    organizationId,
    userId,
    meetingId,
  }: MeetingRequest): Promise<ExtractionRow | null> {
    const visible = await this.visibleMeetings(organizationId, userId);
    if (!visible) return null;
    const run = await visible
      .andWhere('meeting.id = :meetingId', { meetingId })
      .innerJoin(ExtractionRun, 'run', 'run.meetingId = meeting.id')
      .select('run.status', 'status')
      .addSelect('run.relationshipStatus', 'relationshipStatus')
      .addSelect("run.result->'profile'", 'profile')
      .getRawOne<Omit<ExtractionRow, 'items'>>();
    if (!run) return null;
    if (!this.configured && run.status !== 'completed')
      return { status: 'unconfigured', relationshipStatus: null, items: [] };
    const items =
      run.status === 'completed'
        ? await this.items.read({ organizationId, userId }, { meetingId })
        : [];
    const relationshipStatus =
      run.status !== 'completed'
        ? null
        : !this.configured && run.relationshipStatus !== 'completed'
          ? 'unconfigured'
          : run.relationshipStatus;
    return {
      status: run.status,
      relationshipStatus,
      items,
      ...(run.status === 'completed' && run.profile
        ? { profile: run.profile }
        : {}),
    };
  }

  private async visibleMeetings(
    organizationId: string,
    userId: string,
  ): Promise<SelectQueryBuilder<Meeting> | null> {
    const member = await this.source
      .getRepository(User)
      .existsBy({ organizationId, id: userId });
    if (!member) return null;

    // Join only this viewer's grants. Admin status never grants meeting access.
    return this.source
      .getRepository(Meeting)
      .createQueryBuilder('meeting')
      .innerJoin(
        'meeting_readers',
        'reader',
        'reader.meeting_id = meeting.id AND reader.user_id = :userId',
        { userId },
      );
  }
}
