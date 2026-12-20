import { registerAs } from '@nestjs/config';
import { graphValidator } from './validators/index.js';

export default registerAs('graph', () => {
  const env = graphValidator.parse(process.env);
  return {
    uri: `bolt://${env.NEO4J_HOST}:${env.NEO4J_BOLT_PORT}`,
    database: env.NEO4J_DATABASE,
    user: env.NEO4J_USER,
    password: env.NEO4J_PASSWORD,
  };
});
