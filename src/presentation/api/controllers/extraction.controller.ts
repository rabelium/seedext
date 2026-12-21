import {
  Controller,
  Get,
  Header,
  HttpCode,
  NotFoundException,
  Param,
  Post,
} from '@nestjs/common';
import { EventBus } from '@rabelium/cqrs';
import type { Extraction, MeetingRequest, WorkspaceMessages } from '../types';

@Controller(
  'organizations/:organizationId/users/:userId/meetings/:meetingId/extraction',
)
export class ExtractionController {
  constructor(private readonly bus: EventBus<WorkspaceMessages>) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  async get(@Param() params: MeetingRequest): Promise<Extraction> {
    const run = await this.bus.execute('extraction.get.v1', params);
    if (!run) throw new NotFoundException();
    return run;
  }

  @Post('retry')
  @HttpCode(202)
  @Header('Cache-Control', 'private, no-store')
  async retry(@Param() params: MeetingRequest): Promise<Extraction> {
    const run = await this.bus.execute('extraction.retry.v1', params);
    if (!run) throw new NotFoundException();
    return run;
  }
}
