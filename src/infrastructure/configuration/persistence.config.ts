import { registerAs } from '@nestjs/config';
import { persistenceValidator } from './validators/index.js';

export default registerAs('persistence', () => {
  const env = persistenceValidator.parse(process.env);
  return {
    bootstrap: env.POSTGRES_BOOTSTRAP === 'true',
    connection: {
      type: 'postgres' as const,
      poolSize: 8,
      connectTimeoutMS: 1500,
      extra: { statement_timeout: 1800 },
      host: env.POSTGRES_HOST,
      port: env.POSTGRES_PORT,
      database: env.POSTGRES_DB,
      username: env.POSTGRES_USER,
      password: env.POSTGRES_PASSWORD,
    },
  };
});
