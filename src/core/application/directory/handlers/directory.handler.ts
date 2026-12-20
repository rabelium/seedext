import { Injectable } from '@nestjs/common';
import { QueryHandler } from '@rabelium/cqrs';
import {
  ListOrganizationsUseCase,
  ListUsersUseCase,
  type OrganizationQuery,
} from '@seedext/domain';
import { organizationsMapper, usersMapper } from '../mappers';
import type { OrganizationsResponse, UsersResponse } from '../types';

@Injectable()
export class DirectoryHandler {
  constructor(
    private readonly listOrganizations: ListOrganizationsUseCase,
    private readonly listUsers: ListUsersUseCase,
  ) {}

  @QueryHandler('directory.organizations.v1')
  async organizations(): Promise<OrganizationsResponse> {
    return organizationsMapper.parse(await this.listOrganizations.execute());
  }

  @QueryHandler('directory.users.v1')
  async users({ organizationId }: OrganizationQuery): Promise<UsersResponse> {
    return usersMapper.parse(await this.listUsers.execute(organizationId));
  }
}
