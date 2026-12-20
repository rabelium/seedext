import { z } from 'zod';

export const hostValidator = z.string().trim().min(1).default('127.0.0.1');
