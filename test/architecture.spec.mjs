import { test } from 'vitest';
import { tmpdir } from 'node:os';
import assert from 'node:assert/strict';
import {
  readFileSync,
  globSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { join, sep } from 'node:path';
import ts from 'typescript';
import { spawnSync } from 'node:child_process';

const layers = [
  'presentation/api',
  'presentation/web',
  'core/application',
  'core/domain',
  'infrastructure',
];
const root = join(import.meta.dirname, '..');

function dependencies(path) {
  return JSON.parse(readFileSync(join(root, path, 'package.json'), 'utf8'))
    .dependencies;
}

test('layers only import their own code and declared external dependencies', () => {
  for (const role of layers) {
    const dir = join(root, 'src', role);
    const available = dependencies('src/' + role);
    for (const name of Object.keys(available)) {
      assert(!name.startsWith('@seedext/'), role + ' depends on ' + name);
      assert.notEqual(name, '@rabelium/cqrs-redis');
    }
    for (const entry of globSync('**/*.{ts,tsx}', {
      cwd: dir,
      exclude: [
        'node_modules/**',
        'dist/**',
        '**/*.spec.ts',
        '**/routeTree.gen.ts',
        'vite.config.ts',
      ],
    })) {
      const file = join(dir, entry);
      const source = readFileSync(file, 'utf8');
      assert.doesNotMatch(
        source,
        /\b(?:CqrsModule|RedisTransport|MemoryTransport|APP_ROLE|CQRS_NAMESPACE|REDIS_\w+)\b/,
      );
      if (role !== 'infrastructure' || !entry.startsWith('configuration' + sep))
        assert.doesNotMatch(source, /process\.env/);
      const { importedFiles } = ts.preProcessFile(source, true, true);
      for (const { fileName: spec } of importedFiles) {
        assert.notEqual(spec, '@rabelium/cqrs-redis');
        if (spec.startsWith('node:')) continue;
        if (role === 'presentation/web' && spec.startsWith('@/')) continue;
        if (spec.startsWith('.')) {
          const target = join(file, '..', spec);
          assert(target.startsWith(dir + sep), file + ' imports ' + spec);
        } else
          assert(
            Object.hasOwn(
              available,
              spec
                .split('/')
                .slice(0, spec.startsWith('@') ? 2 : 1)
                .join('/'),
            ),
            file + ' imports undeclared package ' + spec,
          );
      }
    }
  }
});

test.each([
  ['PORT', '65536'],
  ['WEB_PORT', '3.5'],
  ['CQRS_TRANSPORT', 'unknown'],
  ['CQRS_NAMESPACE', 'invalid namespace'],
  ['REDIS_PORT', '0'],
  ['REDIS_PASSWORD', ''],
  ['POSTGRES_PORT', 'bad'],
  ['POSTGRES_PASSWORD', ''],
  ['NEO4J_BOLT_PORT', '-2'],
  ['NEO4J_HOST', '  '],
])('rejects invalid %s before connecting', (key, value) => {
  const cwd = mkdtempSync(join(tmpdir(), 'seedext-config-'));
  try {
    writeFileSync(
      join(cwd, '.env'),
      [
        'REDIS_PASSWORD=secret-redis',
        'POSTGRES_HOST=localhost',
        'POSTGRES_DB=seedext',
        'POSTGRES_USER=tester',
        'POSTGRES_PASSWORD=secret-postgres',
        'NEO4J_HOST=localhost',
        'NEO4J_USER=neo4j',
        'NEO4J_PASSWORD=secret-neo4j',
      ].join('\n'),
    );
    const result = spawnSync(
      process.execPath,
      [join(root, 'src/dist/main.js')],
      {
        cwd,
        env: { [key]: value },
        encoding: 'utf8',
        timeout: 5000,
      },
    );
    assert.equal(result.status, 1);
    assert.match(result.stderr, new RegExp('"' + key + '"'));
    assert.doesNotMatch(result.stdout + result.stderr, /secret-/);
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});
