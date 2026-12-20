import type { Organization } from '../entities';

export type DirectoryRow = Pick<Organization, 'id' | 'name'>;
