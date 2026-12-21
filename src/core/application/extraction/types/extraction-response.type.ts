import type { z } from 'zod';
import type { extractionMapper } from '../mappers';

export type ExtractionResponse = z.infer<typeof extractionMapper>;
