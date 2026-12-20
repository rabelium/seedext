import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { QueryHandler } from '@rabelium/cqrs';
import type { DataSource, SelectQueryBuilder } from 'typeorm';
import {
  Meeting,
  MeetingParticipant,
  MeetingShare,
  Organization,
  TranscriptTurn,
  User,
} from '../entities';
import type { DirectoryRow, MeetingRow, TranscriptTurnRow } from '../types';

@Injectable()
export class WorkspaceQueryHandler {
  constructor(@InjectDataSource() private readonly source: DataSource) {}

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
      .select('meeting.id', 'id')
      .addSelect('meeting.organizationId', 'organizationId')
      .addSelect('organization.name', 'organizationName')
      .addSelect('meeting.title', 'title')
      .addSelect('meeting.ownerId', 'ownerId')
      .addSelect('owner.name', 'ownerName')
      .addSelect('meeting.startedAt', 'startedAt')
      .addSelect('meeting.durationMinutes', 'durationMinutes')
      .addSelect('participant.userId IS NOT NULL', 'isParticipant')
      .addSelect('share.userId IS NOT NULL', 'isShared')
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
  }: {
    organizationId: string;
    userId: string;
    meetingId: string;
  }): Promise<TranscriptTurnRow[] | null> {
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
      .leftJoin(
        MeetingParticipant,
        'participant',
        'participant.organizationId = meeting.organizationId AND participant.meetingId = meeting.id AND participant.userId = :userId',
      )
      .leftJoin(
        MeetingShare,
        'share',
        'share.organizationId = meeting.organizationId AND share.meetingId = meeting.id AND share.userId = :userId',
      )
      .where(
        `(share.userId IS NOT NULL OR (
          meeting.organizationId = :organizationId
          AND (meeting.ownerId = :userId OR participant.userId IS NOT NULL)
        ))`,
        { organizationId, userId },
      );
  }
}
