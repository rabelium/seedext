import type { DirectoryEntry } from './directory-entry.interface';
import type { OrganizationQuery } from './organization-query.interface';

export interface DirectoryQueries {
  listOrganizations(): Promise<DirectoryEntry[]>;
  listUsers(input: OrganizationQuery): Promise<DirectoryEntry[]>;
}
