import type { z } from 'zod';
import type { extractionResultValidator } from '../validators';

export type ExtractionResult = z.infer<typeof extractionResultValidator>;
