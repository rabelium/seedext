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
import { basename, dirname, join, relative, sep } from 'node:path';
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

test('source files follow the project naming and folder conventions', () => {
  const src = join(root, 'src');
  for (const entry of globSync('**/*.{ts,tsx,mts,mjs}', {
    cwd: src,
    exclude: ['**/node_modules/**', '**/dist/**', '**/routeTree.gen.ts'],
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
      if (
        ts.isClassDeclaration(node) &&
        node.name?.text.endsWith('Controller')
      ) {
        assert.equal(
          dirname(entry),
          join('presentation', 'api', 'controllers'),
          entry,
        );
        assert(entry.endsWith('.controller.ts'), entry);
      }
      if (ts.isClassDeclaration(node) && node.name) {
        const name = node.name.text;
        const domain = entry.startsWith(join('core', 'domain') + sep);
        if (domain) assert(!name.endsWith('Handler'), entry);
        if (name.endsWith('Handler') || name.endsWith('UseCase')) {
          const role = name.endsWith('Handler') ? 'handler' : 'use-case';
          assert.equal(basename(dirname(entry)), role + 's', entry);
          assert(entry.endsWith('.' + role + '.ts'), entry);
          const barrel = readFileSync(
            join(src, dirname(entry), 'index.ts'),
            'utf8',
          );
          assert(barrel.includes(name), entry + ' is missing from its barrel');
          if (role === 'use-case') {
            assert(domain, entry);
            assert(
              node.members.some(
                (member) =>
                  ts.isMethodDeclaration(member) &&
                  member.name.getText(file) === 'execute',
              ),
              entry,
            );
          }
        }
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

    for (const { fileName: spec } of ts.preProcessFile(source, true, true)
      .importedFiles) {
      if (!spec.startsWith('.') && !spec.startsWith('@/')) continue;
      assert.doesNotMatch(
        spec,
        /(?:\.[cm]?[jt]sx?|\/index)$/,
        entry + ' imports ' + spec,
      );
      const from = dirname(join(src, entry));
      const target = spec.startsWith('@/')
        ? join(src, 'presentation/web/src', spec.slice(2))
        : join(from, spec);
      assert.notEqual(target, from, entry + ' imports its own barrel');
      if (dirname(target) === from || existsSync(join(target, 'index.ts')))
        continue;
      assert(
        !existsSync(join(dirname(target), 'index.ts')),
        entry + ' bypasses a barrel via ' + spec,
      );
    }
  }
});

test.each(['domain', 'application'])(
  '%s code belongs to a business area',
  (layer) => {
    const base = join(root, 'src/core', layer);
    for (const file of globSync('**/*.ts', {
      cwd: base,
      exclude: [
        'dist/**',
        'node_modules/**',
        '**/*.spec.ts',
        'index.ts',
        layer + '.module.ts',
      ],
    })) {
      const [area, group] = file.split(sep);
      assert(
        ![
          'models',
          'ports',
          'use-cases',
          'handlers',
          'mappers',
          'types',
          'validators',
        ].includes(area),
        file,
      );
      if (layer === 'application')
        assert(
          existsSync(join(root, 'src/core/domain', area, 'index.ts')),
          file,
        );
      assert(existsSync(join(base, area, 'index.ts')), file);
      if (group === 'index.ts') continue;
      assert(existsSync(join(base, area, group, 'index.ts')), file);
      const source = readFileSync(join(base, file), 'utf8');
      const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest);
      for (const statement of tree.statements.filter(ts.isImportDeclaration)) {
        const spec = statement.moduleSpecifier.text;
        if (!spec.startsWith('.')) continue;
        const target = relative(base, join(base, dirname(file), spec));
        if (target.startsWith(area + sep)) continue;
        assert(
          target && dirname(target) === '.',
          file + ' bypasses the public exports of ' + target,
        );
        const bindings = statement.importClause?.namedBindings;
        assert(bindings && ts.isNamedImports(bindings), file);
        for (const item of bindings.elements) {
          assert.doesNotMatch(
            (item.propertyName ?? item.name).text,
            /(?:Queries|Port|UseCase|Handler)$/,
            file,
          );
        }
      }
    }
  },
);

test('only application can import another layer, and only the domain', () => {
  for (const role of layers) {
    const dir = join(root, 'src', role);
    const available = dependencies('src/' + role);
    if (role === 'core/domain')
      assert(!Object.hasOwn(available, '@rabelium/cqrs'));
    for (const name of Object.keys(available)) {
      if (role === 'core/application' && name === '@seedext/domain') continue;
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
      if (role === 'core/application') {
        assert.doesNotMatch(
          source,
          /\b(?:EventBus|DirectoryQueries|HealthQueries|MeetingQueries|ExtractionPort|RelationshipPort|ItemPort)\b/,
          file,
        );
      }
      if (role === 'core/domain' && entry !== 'domain.module.ts') {
        assert.doesNotMatch(source, /@nestjs\//, file);
      }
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

test('presentation requests target application handlers and the domain adapter targets infrastructure handlers', () => {
  const src = join(root, 'src');
  const routes = (pattern, expression) => {
    const names = globSync(pattern, {
      cwd: src,
      exclude: ['**/dist/**', '**/node_modules/**'],
    }).flatMap((file) =>
      Array.from(
        readFileSync(join(src, file), 'utf8').matchAll(expression),
        (match) => match[1],
      ),
    );
    const distinct = new Set(names);
    if (expression === received)
      assert.equal(
        names.length,
        distinct.size,
        'Duplicate handler in ' + pattern,
      );
    return distinct;
  };
  const sent = /\.execute\(\s*'([^']+)'/g;
  const received = /@(?:Query|Command)Handler\(\s*'([^']+)'/g;
  const application = routes(
    'core/application/*/handlers/*.handler.ts',
    received,
  );
  const infrastructure = routes(
    'infrastructure/**/handlers/*.handler.ts',
    received,
  );
  assert(application.size && infrastructure.size);
  assert.equal(application.intersection(infrastructure).size, 0);
  assert.deepEqual(
    routes('presentation/api/controllers/*.controller.ts', sent),
    application,
  );
  assert.deepEqual(routes('adapters/*.adapter.ts', sent), infrastructure);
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
