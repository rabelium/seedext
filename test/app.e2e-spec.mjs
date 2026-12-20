import { test } from 'vitest';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { promisify } from 'node:util';

function testStack() {
  const project = 'seedext-test-' + randomUUID();
  const env = {
    ...process.env,
    WEB_PORT: '0',
    CQRS_TRANSPORT: 'redis',
    CQRS_NAMESPACE: 'seedext_test',
    REDIS_PASSWORD: randomUUID(),
    POSTGRES_USER: 'tester',
    POSTGRES_DB: 'seedext_test',
    NEO4J_USER: 'neo4j',
    NEO4J_DATABASE: 'neo4j',
    POSTGRES_PASSWORD: randomUUID(),
    NEO4J_PASSWORD: randomUUID(),
  };
  return async (...args) => {
    const { stdout } = await promisify(execFile)(
      'docker',
      ['compose', '-p', project, ...args],
      { env, maxBuffer: 8 * 1024 * 1024 },
    );
    return stdout.trim();
  };
}

test(
  'Start serves the UI and forwards health checks to the private API',
  { timeout: 240_000 },
  async () => {
    const compose = testStack();
    try {
      await compose('up', '--build', '--wait', '--wait-timeout', '120');
      const base = 'http://' + (await compose('port', 'app', '3000'));
      const config = JSON.parse(await compose('config', '--format', 'json'));
      const published = Object.entries(config.services).flatMap(
        ([name, service]) =>
          (service.ports ?? []).map(({ target }) => [name, target]),
      );
      assert.deepEqual(published, [['app', 3000]]);

      const page = await fetch(base);
      assert.equal(page.status, 200);
      const html = await page.text();
      assert.match(html, /System status/);
      const css = html.match(/href="(\/assets\/[^"]+\.css)"/);
      assert(css);
      assert.equal((await fetch(base + css[1])).status, 200);
      const missing = await fetch(base + '/api/unknown');
      assert.equal(missing.status, 404);
      assert.match(missing.headers.get('content-type'), /application\/json/);
      assert.equal((await fetch(base + '/health/ready')).status, 200);
      const check = async (path, status, body) => {
        const response = await fetch(base + '/api/health/' + path, {
          signal: AbortSignal.timeout(5000),
        });
        assert.equal(response.status, status, path);
        if (body) assert.deepEqual(await response.json(), body);
      };

      await check('live', 200, { status: 'ok' });
      await check('ready', 200, { status: 'ready' });
      const tables = await compose(
        'exec',
        '-T',
        'postgres',
        'psql',
        '-U',
        'tester',
        '-d',
        'seedext_test',
        '-Atc',
        'SELECT tablename FROM pg_tables WHERE schemaname = current_schema()',
      );
      assert.equal(tables, '', 'startup should leave the database empty');

      for (const service of ['redis', 'postgres', 'neo4j']) {
        await compose('stop', service);
        await check('ready', 503);
        await check('live', 200, { status: 'ok' });
        await compose('up', '--wait', '--wait-timeout', '60', service);
        await check('ready', 200, { status: 'ready' });
      }
    } finally {
      await compose('down', '--volumes', '--rmi', 'local');
    }
  },
);
