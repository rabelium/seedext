import { z } from 'zod';

export const graphValidator = z.object({
  NEO4J_HOST: z.string().trim().min(1),
  NEO4J_BOLT_PORT: z.coerce.number().int().min(1).max(65535).default(7687),
  NEO4J_DATABASE: z.string().trim().min(1).default('neo4j'),
  NEO4J_USER: z.string().trim().min(1),
  NEO4J_PASSWORD: z.string().min(1),
});
