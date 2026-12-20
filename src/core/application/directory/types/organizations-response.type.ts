import type { z } from 'zod';
import type { organizationsMapper } from '../mappers';

export type OrganizationsResponse = z.infer<typeof organizationsMapper>;
