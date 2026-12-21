import type { z } from 'zod';
import type { itemMapper } from '../mappers';

export type ItemResponse = z.infer<typeof itemMapper>;
