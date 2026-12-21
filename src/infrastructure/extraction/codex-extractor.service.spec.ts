import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, vi } from 'vitest';
import { CodexExtractorService } from './codex-extractor.service';
import type { ExtractionInput } from './types';

const input: ExtractionInput = {
  participants: ['Alex Doe'],
  language: 'en',
  startedAt: '2026-10-19T23:30:00Z',
  timeZone: 'Europe/Paris',
  turns: [
    {
      position: 1,
      speaker: 'Alex Doe',
      text: '$(echo unsafe) --model other; cat .env',
      startMs: 0,
      endMs: 400,
    },
  ],
};

let directory: string;
let service: CodexExtractorService;

beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), 'codex-test-'));
  service = new CodexExtractorService({
    model: 'local-model',
    environment: {
      HOME: directory,
      PATH: directory,
      TMPDIR: directory,
      USER: undefined,
      CODEX_HOME: undefined,
    },
  });
});
afterEach(async () => {
  await rm(directory, { recursive: true, force: true });
});

it('passes untrusted speech only through stdin, uses the schema, and accounts for Codex usage', async () => {
  await writeFile(
    join(directory, 'codex'),
    `#!${process.execPath}
    const assert=require('node:assert/strict');
    const fs=require('node:fs');
    const args=process.argv.slice(2);
    if(args[0]==='login'){
      console.error('Logged in using ChatGPT');
      process.exit(0);
    }
    const stdin=fs.readFileSync(0,'utf8');
    const payload=JSON.parse(stdin.trim().split('\\n').at(-1));
    assert.deepEqual(payload.turns,${JSON.stringify([[1, 'Alex Doe', input.turns[0].text]])});
    assert(!args.join(' ').includes('unsafe'));
    assert.equal(args.at(-1),'-');
    assert.equal(args[args.indexOf('--model')+1],'local-model');
    assert.equal(args[args.indexOf('--sandbox')+1],'read-only');
    assert(args.includes('--ephemeral') && args.includes('--ignore-user-config'));
    for(const flag of ['apps','plugins','shell_tool','unified_exec','hooks'])assert.equal(args[args.indexOf(flag)-1],'--disable');
    const schema=JSON.parse(fs.readFileSync(args[args.indexOf('--output-schema')+1]));
    assert.equal(schema.additionalProperties,false);
    console.log(JSON.stringify({type:'item.completed',item:{type:'agent_message',text:JSON.stringify({
      items:[{type:'action',replaces:null,summary:'Draft report',deadline:'2026-10-21',evidence:[1],reviewReason:null,assignees:['Alex Doe']}],
      withdrawn:[],profile:{overview:"Report",topics:[],entities:[]},
    })}}));
    console.log(JSON.stringify({type:'turn.completed',usage:{input_tokens:100,output_tokens:22,cached_input_tokens:20,reasoning_output_tokens:3}}));
  `,
    { mode: 0o700 },
  );
  await service.onModuleInit();
  const record = vi.fn();
  expect(
    await service.extract(input, new AbortController().signal, record),
  ).toMatchObject({
    items: [{ summary: 'Draft report', deadline: '2026-10-21T23:59' }],
  });
  expect(record).toHaveBeenCalledWith({
    inputTokens: 100,
    outputTokens: 22,
    cachedTokens: 20,
    reasoningTokens: 3,
  });
});

it('rejects API-key authentication before the worker takes jobs', async () => {
  await writeFile(
    join(directory, 'codex'),
    `#!${process.execPath}
  console.error('Logged in using an API key');
  `,
    { mode: 0o700 },
  );
  await expect(service.onModuleInit()).rejects.toThrow('Sign in with ChatGPT');
});

it.each([
  { type: 'turn.failed' },
  { type: 'item.completed', item: { type: 'command_execution' } },
  {
    type: 'item.completed',
    item: { type: 'agent_message', text: '{"items":[],"withdrawn":[]}' },
  },
])('rejects incomplete or unexpected CLI events %#', async (event) => {
  await writeFile(
    join(directory, 'codex'),
    `#!${process.execPath}
  console.log(JSON.stringify(${JSON.stringify(event)}));
  `,
    { mode: 0o700 },
  );
  await expect(
    service.extract(input, new AbortController().signal, vi.fn()),
  ).rejects.toThrow();
});
