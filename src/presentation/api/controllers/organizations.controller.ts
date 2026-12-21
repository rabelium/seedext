import { Controller, Get, Param } from '@nestjs/common';
import { EventBus } from '@rabelium/cqrs';
import type { DirectoryEntry, WorkspaceMessages } from '../types';

@Controller('organizations')
export class OrganizationsController {
  constructor(private readonly bus: EventBus<WorkspaceMessages>) {}

  @Get()
  organizations(): Promise<DirectoryEntry[]> {
    return this.bus.execute('directory.organizations.v1');
  }

  @Get(':organizationId/users')
  users(
    @Param('organizationId') organizationId: string,
  ): Promise<DirectoryEntry[]> {
    return this.bus.execute('directory.users.v1', { organizationId });
  }
}
