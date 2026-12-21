import { registerAs } from '@nestjs/config';
import { codexValidator } from './validators';

export default registerAs('codex', () => {
  const env = codexValidator.parse(process.env);
  return {
    model: env.CODEX_MODEL,
    // The CLI uses its own sign-in. Do not pass application credentials or API keys.
    environment: {
      HOME: env.HOME,
      PATH: env.PATH,
      TMPDIR: env.TMPDIR,
      USER: env.USER,
      CODEX_HOME: env.CODEX_HOME,
    },
  };
});
