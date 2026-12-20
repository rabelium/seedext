import { User } from '../models';
import type { DirectoryQueries } from '../ports';

export class ListUsersUseCase {
  constructor(private readonly queries: DirectoryQueries) {}

  async execute(organizationId: string): Promise<User[]> {
    const users = await this.queries.listUsers({ organizationId });
    return users.map(({ id, name }) => new User(id, name, organizationId));
  }
}
