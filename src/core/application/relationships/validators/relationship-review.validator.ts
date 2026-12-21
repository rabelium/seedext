import { z } from 'zod';

export const relationshipReviewValidator = z.object({ saved: z.boolean() });
