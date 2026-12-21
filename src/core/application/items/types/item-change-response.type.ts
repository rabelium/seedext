import type { z } from 'zod';
import type { itemChangeMapper } from '../mappers';

export type ItemChangeResponse = z.infer<typeof itemChangeMapper>;
