import type { z } from 'zod';
import type { extractionBatchValidator } from '../validators';

export type ExtractionBatch = z.infer<typeof extractionBatchValidator>;
