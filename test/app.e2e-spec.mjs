import { afterAll, beforeAll, test } from 'vitest';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { promisify } from 'node:util';

function testStack() {
  const project = 'seedext-test-' + randomUUID();
  const env = {
    ...process.env,
    COMPOSE_FILE: 'compose.yaml',
    WEB_PORT: '0',
    CQRS_TRANSPORT: 'redis',
    CQRS_NAMESPACE: 'seedext_test',
    REDIS_PASSWORD: randomUUID(),
    POSTGRES_USER: 'tester',
    POSTGRES_BOOTSTRAP: 'true',
    POSTGRES_DB: 'seedext_test',
    NEO4J_USER: 'neo4j',
    NEO4J_DATABASE: 'neo4j',
    POSTGRES_PASSWORD: randomUUID(),
    NEO4J_PASSWORD: randomUUID(),
  };
  const compose = async (...args) => {
    const { stdout } = await promisify(execFile)(
      'docker',
      ['compose', '-p', project, ...args],
      { env, maxBuffer: 8 * 1024 * 1024 },
    );
    return stdout.trim();
  };
  return {
    compose,
    db: (command) =>
      compose('exec', '-T', 'app', 'node', 'dist/main.js', 'db:' + command),
    sql: (query) =>
      compose(
        'exec',
        '-T',
        'postgres',
        'psql',
        '-U',
        'tester',
        '-d',
        'seedext_test',
        '-XAtqc',
        query,
      ),
  };
}

const { compose, db, sql } = testStack();

beforeAll(async () => {
  await compose('up', '--build', '--wait', '--wait-timeout', '120');
}, 240_000);

afterAll(async () => {
  await compose('down', '--volumes', '--rmi', 'local');
}, 60_000);

test(
  'Compose migrates and seeds on startup without overwriting changes on restart',
  { timeout: 60_000 },
  async () => {
    assert.equal(await sql('SELECT count(*) FROM migrations'), '1');
    assert.equal(
      await sql(`
    SELECT (SELECT count(*) FROM organizations), (SELECT count(*) FROM users),
      (SELECT count(*) FROM meetings), (SELECT count(*) FROM meeting_participants),
      (SELECT count(*) FROM meeting_shares), (SELECT count(DISTINCT meeting_id) FROM transcript_turns),
      (SELECT count(*) FROM transcript_turns)
  `),
      '2|22|12|44|10|12|1435',
    );
    assert.equal(
      await sql(
        "SELECT user_id FROM meeting_shares WHERE meeting_id = 'm-010'",
      ),
      'u-201',
    );
    for (const table of ['meeting_shares', 'meeting_participants']) {
      await assert.rejects(
        sql(`INSERT INTO ${table} (organization_id, meeting_id, user_id)
      VALUES ('org-trois-rivieres', 'm-010', 'u-103')`),
        /foreign key constraint/,
      );
    }
    const turns = JSON.parse(
      await sql(`
      SELECT json_object_agg(meeting_id, turns) FROM (
        SELECT meeting_id, json_agg(
          json_build_array(position, speaker, start_ms, end_ms, text) ORDER BY position
        ) AS turns
        FROM transcript_turns GROUP BY meeting_id
      ) AS transcripts
    `),
    );
    for (const [id, rows] of Object.entries(turns)) {
      const file = new URL(
        `../src/infrastructure/fixtures/transcripts/${id}.json`,
        import.meta.url,
      );
      const fixture = JSON.parse(await readFile(file, 'utf8'));
      assert.deepEqual(
        rows,
        fixture.turns.map((turn, index) => [
          index + 1,
          turn.speaker,
          Math.round(turn.start * 1000),
          Math.round(turn.end * 1000),
          turn.text,
        ]),
        id,
      );
    }
    await sql("UPDATE meetings SET title = 'Edited' WHERE id = 'm-010'");
    await sql("DELETE FROM meeting_shares WHERE meeting_id = 'm-010'");
    await compose('restart', 'app');
    await compose('up', '--wait', '--no-deps', 'app');
    assert.equal(
      await sql("SELECT title FROM meetings WHERE id = 'm-010'"),
      'Edited',
    );
    assert.equal(
      await sql(
        "SELECT count(*) FROM meeting_shares WHERE meeting_id = 'm-010'",
      ),
      '0',
    );
    assert.equal(await sql('SELECT count(*) FROM transcript_turns'), '1435');
    assert.match(await compose('logs', 'app'), /Inserted 0 of 12/);
    assert.match(await db('seed'), /Inserted 0 of 12/);
    await db('revert');
    assert.equal(
      await sql(
        'SELECT tablename FROM pg_tables WHERE schemaname = current_schema()',
      ),
      'migrations',
    );
    assert.match(await db('status'), /\[ \] InitialMeetings/);
    await db('migrate');
    assert.equal(await sql('SELECT count(*) FROM meetings'), '0');
    assert.match(await db('seed'), /Inserted 12 of 12/);
    assert.equal(await sql('SELECT count(*) FROM transcript_turns'), '1435');
  },
);

test(
  'Start serves the UI and forwards health checks to the private API',
  { timeout: 240_000 },
  async () => {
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

    for (const service of ['redis', 'postgres', 'neo4j']) {
      await compose('stop', service);
      await check('ready', 503);
      await check('live', 200, { status: 'ok' });
      await compose('up', '--wait', '--wait-timeout', '60', service);
      await check('ready', 200, { status: 'ready' });
    }
  },
);
