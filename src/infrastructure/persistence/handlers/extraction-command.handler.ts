import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { CommandHandler } from '@rabelium/cqrs';
import type { DataSource } from 'typeorm';
import { ExtractionRun } from '../entities';
import type { MeetingRequest } from '../types';

@Injectable()
export class ExtractionCommandHandler {
  constructor(@InjectDataSource() private readonly source: DataSource) {}

  @CommandHandler('store.extraction.retry.v1')
  async retryExtraction({
    organizationId,
    userId,
    meetingId,
  }: MeetingRequest): Promise<boolean> {
    // The composite owner FK guarantees membership. Only a failed run can transition.
    const update = await this.source
      .createQueryBuilder()
      .update(ExtractionRun)
      .set({
        status: 'queued',
        startedAt: null,
        finishedAt: null,
        provider: null,
      })
      .where("meeting_id = :meetingId AND status = 'failed'", { meetingId })
      .andWhere(
        `EXISTS (SELECT 1 FROM meetings m WHERE m.id = :meetingId
        AND m.organization_id = :organizationId AND m.owner_id = :userId)`,
        { organizationId, userId },
      )
      .execute();
    return update.affected === 1;
  }
}
