import { Organization } from '../models';
import type { DirectoryQueries } from '../ports';

export class ListOrganizationsUseCase {
  constructor(private readonly queries: DirectoryQueries) {}

  async execute(): Promise<Organization[]> {
    const organizations = await this.queries.listOrganizations();
    return organizations.map(({ id, name }) => new Organization(id, name));
  }
}
