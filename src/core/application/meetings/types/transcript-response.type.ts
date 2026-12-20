import type { z } from 'zod';
import type { transcriptMapper } from '../mappers';

export type TranscriptResponse = z.infer<typeof transcriptMapper>;
