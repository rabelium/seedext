import { test } from 'vitest';
import { tmpdir } from 'node:os';
import assert from 'node:assert/strict';
import {
  existsSync,
  readFileSync,
  globSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { basename, dirname, join, sep } from 'node:path';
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

test('source files follow the declaration, validator and helper conventions', () => {
  const src = join(root, 'src');
  for (const entry of globSync('**/*.{ts,tsx,mts}', {
    cwd: src,
    exclude: [
      '**/node_modules/**',
      '**/dist/**',
      '**/routeTree.gen.ts',
      '**/*.spec.ts',
    ],
  })) {
    const source = readFileSync(join(src, entry), 'utf8');
    const file = ts.createSourceFile(entry, source, ts.ScriptTarget.Latest);
    const declarations = [];
    function visit(node) {
      if (
        ts.isCallExpression(node) &&
        node.expression.getText(file).startsWith('z.')
      ) {
        assert.equal(basename(dirname(entry)), 'validators', entry);
        assert(entry.endsWith('.validator.ts'), entry);
      }
      if (ts.isClassDeclaration(node) && node.name?.text.endsWith('Helper')) {
        assert.equal(basename(dirname(entry)), 'helpers', entry);
        assert(entry.endsWith('.helper.ts'), entry);
        for (const method of node.members.filter(ts.isMethodDeclaration)) {
          assert(
            ts.getCombinedModifierFlags(method) & ts.ModifierFlags.Static,
            entry,
          );
        }
      }
      if (
        ts.isClassDeclaration(node) ||
        ts.isInterfaceDeclaration(node) ||
        ts.isTypeAliasDeclaration(node)
      ) {
        declarations.push(node.name?.text ?? 'anonymous class');
      }
      ts.forEachChild(node, visit);
    }
    visit(file);
    if (entry.startsWith('infrastructure' + sep)) {
      const databaseVendor = /postgres|neo4j/i;
      assert.doesNotMatch(entry, databaseVendor);
      for (const name of declarations) {
        assert.doesNotMatch(name, databaseVendor, entry);
      }
    }
    assert(
      declarations.length <= 1,
      entry + ' declares ' + declarations.join(', '),
    );

    for (const statement of file.statements.filter(ts.isImportDeclaration)) {
      const spec = statement.moduleSpecifier.text;
      if (!spec.startsWith('.') && !spec.startsWith('@/')) continue;
      const from = dirname(join(src, entry));
      const target = spec.startsWith('@/')
        ? join(src, 'presentation/web/src', spec.slice(2))
        : join(from, spec);
      if (dirname(target) === from) {
        assert.notEqual(
          basename(target),
          'index.js',
          entry + ' imports its own barrel',
        );
      } else if (existsSync(join(dirname(target), 'index.ts'))) {
        assert.equal(
          basename(target),
          'index.js',
          entry + ' bypasses a barrel via ' + spec,
        );
      }
    }
  }
});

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
  ['POSTGRES_BOOTSTRAP', 'invalid'],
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
