import {
  Controller,
  Get,
  Header,
  HttpCode,
  NotFoundException,
  Param,
  Put,
  Delete,
} from '@nestjs/common';
import { EventBus } from '@rabelium/cqrs';
import type {
  AnalysisPath,
  WorkspaceMessages,
  MeetingRequest,
  Relationship,
} from '../types';

@Controller(
  'organizations/:organizationId/users/:userId/meetings/:meetingId/relationships',
)
export class RelationshipsController {
  constructor(private readonly bus: EventBus<WorkspaceMessages>) {}

  @Get(':itemId/analysis')
  @Header('Cache-Control', 'private, no-store')
  async analyze(
    @Param() input: MeetingRequest & { itemId: string },
  ): Promise<AnalysisPath[]> {
    const paths = await this.bus.execute('relationships.analyze.v1', input);
    if (!paths) throw new NotFoundException();
    return paths;
  }

  @Get()
  @Header('Cache-Control', 'private, no-store')
  async list(@Param() input: MeetingRequest): Promise<Relationship[]> {
    const rows = await this.bus.execute('relationships.list.v1', input);
    if (!rows) throw new NotFoundException();
    return rows;
  }

  @Put(':relationId')
  @HttpCode(204)
  accept(
    @Param() input: MeetingRequest & { relationId: string },
  ): Promise<void> {
    return this.review(input, true);
  }

  @Delete(':relationId')
  @HttpCode(204)
  dismiss(
    @Param() input: MeetingRequest & { relationId: string },
  ): Promise<void> {
    return this.review(input, false);
  }

  private async review(
    input: MeetingRequest & { relationId: string },
    accept: boolean,
  ): Promise<void> {
    if (
      !(await this.bus.execute('relationships.review.v1', { ...input, accept }))
    )
      throw new NotFoundException();
  }
}
