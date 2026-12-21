import { execFile } from 'node:child_process';
import { mkdtemp, writeFile, unlink, rmdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { Inject, Injectable, type OnModuleInit } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { codexConfig } from '../configuration';
import type { ExtractionUsage, StructuredRequest } from './types';
import { codexEventValidator } from './validators';
import { StructuredExtractorService } from './structured-extractor.service';

@Injectable()
export class CodexExtractorService
  extends StructuredExtractorService
  implements OnModuleInit
{
  readonly enabled = true;

  constructor(
    @Inject(codexConfig.KEY)
    private readonly config: ConfigType<typeof codexConfig>,
  ) {
    super();
  }

  get version(): string {
    return 'codex-v1:' + (this.config.model ?? 'default');
  }

  async onModuleInit(): Promise<void> {
    // Check before taking a lease, so a missing login leaves the queue intact.
    const status = await promisify(execFile)('codex', ['login', 'status'], {
      env: this.config.environment,
      timeout: 10000,
    }).catch(() => null);
    if (
      !status ||
      !/logged in using chatgpt/i.test(status.stdout + status.stderr)
    )
      throw new Error(
        'Sign in with ChatGPT using codex login before starting the local worker.',
      );
  }

  protected async request(
    request: StructuredRequest,
    signal: AbortSignal,
    recordUsage: (usage: ExtractionUsage) => Promise<void>,
  ): Promise<string> {
    const directory = await mkdtemp(join(tmpdir(), 'seedext-codex-'));
    const schema = join(directory, 'schema.json');
    try {
      await writeFile(schema, JSON.stringify(request.schema), {
        mode: 0o600,
      });
      const args = [
        'exec',
        '--ephemeral',
        '--ignore-user-config',
        '--skip-git-repo-check',
        '--sandbox',
        'read-only',
        '--no-subagents',
        '--disable',
        'shell_tool',
        '--disable',
        'unified_exec',
        '--disable',
        'hooks',
        '--disable',
        'plugins',
        '--disable',
        'apps',
        '--disable',
        'image_generation',
        '-c',
        'web_search="disabled"',
        '-c',
        'approval_policy="never"',
        '-c',
        'model_reasoning_effort="low"',
        ...(this.config.model ? ['--model', this.config.model] : []),
        '--output-schema',
        schema,
        '--json',
        '-',
      ];
      const run = promisify(execFile)('codex', args, {
        cwd: directory,
        env: this.config.environment,
        signal,
        timeout: 75000,
        killSignal: 'SIGKILL',
        maxBuffer: 1024 * 1024,
      });
      // Only stdin carries untrusted text. It never becomes an argument or a shell command.
      run.child.stdin
        ?.on('error', () => run.child.kill())
        .end(
          request.instructions +
            '\nReturn JSON only. Do not use any tools.\n' +
            request.context,
        );
      const { stdout } = await run;
      let text: string | undefined;
      let completed = false;
      for (const line of stdout.trim().split(/\r?\n/)) {
        const event = codexEventValidator.parse(JSON.parse(line));
        if (completed)
          throw new Error('Unexpected event after Codex completion');
        if (
          event.type === 'item.completed' &&
          event.item.type === 'agent_message'
        )
          text = event.item.text;
        if (event.type === 'turn.completed') {
          await recordUsage(event.usage);
          completed = true;
        }
      }
      if (!completed || !text)
        throw new Error('Missing complete Codex response');
      return text;
    } finally {
      await unlink(schema).catch(() => undefined);
      await rmdir(directory);
    }
  }
}
