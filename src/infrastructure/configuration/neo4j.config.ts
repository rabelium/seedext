import { registerAs } from '@nestjs/config';
import { z } from 'zod';

const schema = z.object({
  NEO4J_HOST: z.string().trim().min(1),
  NEO4J_BOLT_PORT: z.coerce.number().int().min(1).max(65535).default(7687),
  NEO4J_DATABASE: z.string().trim().min(1).default('neo4j'),
  NEO4J_USER: z.string().trim().min(1),
  NEO4J_PASSWORD: z.string().min(1),
});

export default registerAs('neo4j', () => {
  const env = schema.parse(process.env);
  return {
    uri: `bolt://${env.NEO4J_HOST}:${env.NEO4J_BOLT_PORT}`,
    database: env.NEO4J_DATABASE,
    user: env.NEO4J_USER,
    password: env.NEO4J_PASSWORD,
  };
});
