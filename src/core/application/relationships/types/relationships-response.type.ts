import type { z } from 'zod';
import type { relationshipsMapper } from '../mappers';

export type RelationshipsResponse = z.infer<typeof relationshipsMapper>;
