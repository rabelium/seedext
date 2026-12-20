import { Injectable } from '@nestjs/common';
import { QueryHandler } from '@rabelium/cqrs';
import {
  GetTranscriptUseCase,
  ListMeetingsUseCase,
  type TranscriptQuery,
  type ViewerQuery,
} from '@seedext/domain';
import { meetingsMapper, transcriptMapper } from '../mappers';
import type { MeetingsResponse, TranscriptResponse } from '../types';

@Injectable()
export class MeetingsHandler {
  constructor(
    private readonly listMeetings: ListMeetingsUseCase,
    private readonly getTranscript: GetTranscriptUseCase,
  ) {}

  @QueryHandler('meetings.visible.v1')
  async meetings({
    organizationId,
    userId,
  }: ViewerQuery): Promise<MeetingsResponse> {
    const meetings = await this.listMeetings.execute(organizationId, userId);
    return meetingsMapper.parse(meetings);
  }

  @QueryHandler('meetings.transcript.v1')
  async transcript({
    organizationId,
    userId,
    meetingId,
  }: TranscriptQuery): Promise<TranscriptResponse> {
    const transcript = await this.getTranscript.execute(
      organizationId,
      userId,
      meetingId,
    );
    return transcriptMapper.parse(transcript);
  }
}
