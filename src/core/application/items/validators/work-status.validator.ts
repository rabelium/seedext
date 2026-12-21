import { z } from 'zod';

export const workStatusValidator = z.enum(['open', 'completed', 'cancelled']);
