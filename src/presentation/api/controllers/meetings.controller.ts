import {
  Controller,
  ForbiddenException,
  Get,
  Header,
  NotFoundException,
  Param,
} from '@nestjs/common';
import { EventBus } from '@rabelium/cqrs';
import type {
  MeetingSummary,
  TranscriptTurn,
  WorkspaceMessages,
} from '../types';

@Controller('organizations/:organizationId/users/:userId/meetings')
export class MeetingsController {
  constructor(private readonly bus: EventBus<WorkspaceMessages>) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  async meetings(
    @Param('organizationId') organizationId: string,
    @Param('userId') userId: string,
  ): Promise<MeetingSummary[]> {
    const meetings = await this.bus.execute('meetings.visible.v1', {
      organizationId,
      userId,
    });
    if (meetings === null) throw new ForbiddenException();
    return meetings;
  }

  @Get(':meetingId/transcript')
  @Header('Cache-Control', 'private, no-store')
  async transcript(
    @Param('organizationId') organizationId: string,
    @Param('userId') userId: string,
    @Param('meetingId') meetingId: string,
  ): Promise<TranscriptTurn[]> {
    const turns = await this.bus.execute('meetings.transcript.v1', {
      organizationId,
      userId,
      meetingId,
    });
    // Do not distinguish a private meeting from a nonexistent one.
    if (turns === null) throw new NotFoundException();
    return turns;
  }
}
