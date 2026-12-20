import type { z } from 'zod';
import type { meetingsMapper } from '../mappers';

export type MeetingsResponse = z.infer<typeof meetingsMapper>;
