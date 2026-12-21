import { afterAll, beforeAll, test, vi } from 'vitest';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { promisify } from 'node:util';
import { RelationshipQuery } from '../src/infrastructure/graph/queries';

function testStack() {
  const project = 'seedext-test-' + randomUUID();
  const env = {
    ...process.env,
    COMPOSE_FILE: 'compose.yaml:test/compose.yaml',
    WEB_PORT: '0',
    EXTRACTION_PROVIDER: 'openai',
    OPENAI_API_KEY: 'test-key',
    OPENAI_MODEL: 'test-model',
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
    cypher: (...args) =>
      compose(
        'exec',
        '-T',
        'neo4j',
        'sh',
        '-c',
        'cypher-shell --format plain -u "${NEO4J_AUTH%%/*}" -p "${NEO4J_AUTH#*/}" "$@"',
        'sh',
        ...args,
      ),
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

const { compose, cypher, db, sql } = testStack();

beforeAll(async () => {
  await compose('up', '--build', '--wait', '--wait-timeout', '120');
}, 240_000);

afterAll(async () => {
  await compose('down', '--volumes', '--rmi', 'local');
}, 60_000);

test('the organization and viewer determine which meetings are visible', async () => {
  const base =
    'http://' + (await compose('port', 'app', '3000')) + '/api/organizations';
  const organizations = await (await fetch(base)).json();
  assert.deepEqual(
    organizations.map(({ id }) => id),
    ['org-tilleul', 'org-trois-rivieres'],
  );

  const fixtures = new URL('../src/infrastructure/fixtures/', import.meta.url);
  const users = JSON.parse(
    await readFile(new URL('users.json', fixtures), 'utf8'),
  );
  const meetings = JSON.parse(
    await readFile(new URL('meetings.json', fixtures), 'utf8'),
  );
  for (const organization of organizations) {
    const url = base + '/' + organization.id + '/users';
    const members = await (await fetch(url)).json();
    assert.deepEqual(
      members,
      users
        .filter((user) => user.organization_id === organization.id)
        .map(({ id, name }) => ({ id, name })),
    );

    for (const member of members) {
      const response = await fetch(url + '/' + member.id + '/meetings');
      assert.equal(response.status, 200);
      assert.match(response.headers.get('cache-control'), /no-store/);
      const expected = meetings
        .filter(
          (meeting) =>
            meeting.shared_with.includes(member.id) ||
            (meeting.organization_id === organization.id &&
              (meeting.owner_id === member.id ||
                meeting.participant_ids.includes(member.id))),
        )
        .sort((a, b) => Date.parse(b.started_at) - Date.parse(a.started_at))
        .map((meeting) => ({
          id: meeting.id,
          title: meeting.title,
          organizationName: organizations.find(
            (org) => org.id === meeting.organization_id,
          ).name,
          ownerName: users.find((user) => user.id === meeting.owner_id).name,
          startedAt: new Date(meeting.started_at).toISOString(),
          durationMinutes: meeting.duration_minutes,
          access:
            meeting.owner_id === member.id
              ? 'owner'
              : meeting.participant_ids.includes(member.id)
                ? 'participant'
                : 'shared',
        }));
      const summaries = await response.json();
      assert.deepEqual(
        summaries.map(
          ({ actionCount, decisionCount, isExtracting, ...meeting }) => {
            assert.equal(typeof isExtracting, 'boolean');
            assert.ok(
              Number.isInteger(actionCount) && Number.isInteger(decisionCount),
            );
            return meeting;
          },
        ),
        expected,
        member.id,
      );

      // A caller can request a transcript without ever using the meeting list.
      for (const { id } of meetings) {
        const transcript = await fetch(
          url + '/' + member.id + '/meetings/' + id + '/transcript',
        );
        const context = member.id + ' / ' + id;
        if (!expected.some((meeting) => meeting.id === id)) {
          assert.equal(transcript.status, 404, context);
          continue;
        }
        assert.equal(transcript.status, 200, context);
        assert.match(transcript.headers.get('cache-control'), /no-store/);
        const fixture = JSON.parse(
          await readFile(
            new URL('transcripts/' + id + '.json', fixtures),
            'utf8',
          ),
        );
        assert.deepEqual(
          await transcript.json(),
          fixture.turns.map((turn, index) => ({
            position: index + 1,
            speaker: turn.speaker,
            startMs: Math.round(turn.start * 1000),
            endMs: Math.round(turn.end * 1000),
            text: turn.text,
          })),
          context,
        );
      }
    }
  }

  for (const user of ['u-103', 'unknown']) {
    const denied = await fetch(
      base + '/org-trois-rivieres/users/' + user + '/meetings',
    );
    assert.equal(denied.status, 403);
    const transcript = await fetch(denied.url + '/m-010/transcript');
    assert.equal(transcript.status, 404);
  }
  const viewer = base + '/org-tilleul/users/u-101/meetings/';
  const hidden = await fetch(viewer + 'm-005/transcript');
  const missing = await fetch(viewer + 'unknown/transcript');
  assert.equal(missing.status, 404);
  assert.deepEqual(await hidden.json(), await missing.json());
}, 30_000);

test(
  'authorizes extraction reads and retries without blocking transcripts',
  { timeout: 90_000 },
  async () => {
    const base =
      'http://' +
      (await compose('port', 'app', '3000')) +
      '/api/organizations/org-tilleul/users/';
    const path = (user, meeting) =>
      base + user + '/meetings/' + meeting + '/extraction';
    const owner = path('u-102', 'm-003');
    const retry = (url) => fetch(url + '/retry', { method: 'POST' });
    const read = async (url) => {
      const response = await fetch(url);
      assert.equal(response.status, 200);
      assert.match(response.headers.get('cache-control'), /no-store/);
      return response.json();
    };
    await vi.waitFor(
      async () => assert.equal((await read(owner)).status, 'failed'),
      { interval: 300, timeout: 15000 },
    );
    assert.equal((await retry(path('u-103', 'm-003'))).status, 404);
    assert.equal((await retry(path('u-105', 'm-003'))).status, 404);
    const responses = await Promise.all([retry(owner), retry(owner)]);
    assert.deepEqual(
      responses.map((r) => r.status).sort((a, b) => a - b),
      [202, 404],
    );
    assert(['queued', 'processing'].includes((await read(owner)).status));
    assert.equal(
      (await fetch(base + 'u-102/meetings/m-003/transcript')).status,
      200,
    );

    await vi.waitFor(
      async () =>
        assert.equal(
          await sql(
            "SELECT count(*) FROM extraction_runs WHERE status='completed' AND relationship_status='completed'",
          ),
          '12',
        ),
      { interval: 500, timeout: 35000 },
    );
    const summaries = await read(base + 'u-102/meetings');
    for (const meeting of summaries) {
      const { items } = await read(path('u-102', meeting.id));
      assert.equal(meeting.isExtracting, false);
      assert.equal(
        meeting.actionCount,
        items.filter((item) => item.type === 'action').length,
      );
      assert.equal(
        meeting.decisionCount,
        items.filter((item) => item.type === 'decision').length,
      );
    }
    const run = await read(owner);
    assert.equal(
      await sql(`SELECT count(*) FROM extraction_runs WHERE provider='openai-v2:test-model'
      AND (result->>'inputTokens')::int > 0 AND (result->>'outputTokens')::int > 0`),
      '12',
    );
    assert(!Object.hasOwn(run, 'provider'));
    assert.equal(
      await sql(`SELECT outcome,input_tokens,output_tokens,cached_tokens,reasoning_tokens
      FROM extraction_attempts WHERE stage='items' AND meeting_id='m-003' ORDER BY attempt`),
      'failed|100|50|10|5\ncompleted|100|50|10|5',
    );
    assert.equal(
      await sql(`SELECT input_tokens>100 AND input_tokens=(result->>'inputTokens')::int
        AND output_tokens=(result->>'outputTokens')::int AND cached_tokens=input_tokens/10
        FROM extraction_attempts JOIN extraction_runs USING(meeting_id,attempt) WHERE stage='items' AND meeting_id='m-004'`),
      't',
    );
    assert.equal(run.items[0].type, 'decision');
    assert.match(run.items[0].summary, /30 novembre 2026/);
    assert(!Object.hasOwn(run.items[0], 'deadline'));
    assert(!Object.hasOwn(run.items[0], 'assignees'));
    assert.equal(run.items[1].deadline, '2026-10-21T23:59');
    assert.equal(run.items[5].deadline, null);
    assert.equal(
      await sql("SELECT count(deadline) FROM items WHERE type='decision'"),
      '0',
    );
    await assert.rejects(
      sql("UPDATE items SET deadline=now() WHERE type='decision'"),
      /item_assignments/,
    );
    assert.equal(
      await sql(
        "SELECT deadline AT TIME ZONE 'UTC' FROM items WHERE meeting_id='m-011' AND position=2",
      ),
      '2026-11-06 22:59:00',
    );
    assert.deepEqual(run.items[1].assignees, ['Théo Marchand']);
    assert.deepEqual(run.items[1].evidence, [3, 7, 8]);
    assert.equal((await retry(owner)).status, 404);
    assert.equal(
      await sql("SELECT attempt FROM extraction_runs WHERE meeting_id='m-003'"),
      '2',
    );
    assert.equal((await fetch(path('u-105', 'm-003'))).status, 404);
    assert.equal((await fetch(path('u-102', 'm-010'))).status, 404);
    assert.equal((await fetch(path('u-103', 'missing'))).status, 404);
    assert.equal((await fetch(path('u-201', 'm-010'))).status, 404);
    assert.equal((await read(path('u-103', 'm-010'))).items.length, 8);
    const empty = await read(
      base.replace('org-tilleul', 'org-trois-rivieres') +
        'u-210/meetings/m-008/extraction',
    );
    assert.deepEqual(empty, {
      status: 'completed',
      relationshipStatus: 'completed',
      profile: {
        overview: 'Weekly review',
        topics: ['Planning'],
        entities: [],
      },
      items: [],
    });

    // Retrying only the link pass must preserve the outcomes and all decision IDs.
    const beforeLinks = await sql(
      "SELECT array_agg(id ORDER BY id) FROM item_relations WHERE detected_in='m-003'",
    );
    await sql(
      "UPDATE extraction_runs SET relationship_status='failed' WHERE meeting_id='m-003'",
    );
    const evaluate = () =>
      compose('exec', '-T', 'app', 'node', 'dist/main.js', 'evaluate');
    await assert.rejects(
      evaluate(),
      /Incomplete extraction or relationships for m-003/,
    );
    const partial = await read(owner);
    assert.equal(partial.status, 'completed');
    assert.equal(partial.relationshipStatus, 'failed');
    assert.deepEqual(partial.items, run.items);
    assert.equal((await retry(path('u-103', 'm-003'))).status, 404);
    assert.equal((await retry(owner)).status, 202);
    await vi.waitFor(
      async () =>
        assert.equal((await read(owner)).relationshipStatus, 'completed'),
      { timeout: 10000, interval: 400 },
    );
    assert.equal(
      await sql(
        "SELECT array_agg(id ORDER BY id) FROM item_relations WHERE detected_in='m-003'",
      ),
      beforeLinks,
    );
    assert.equal(
      await sql(
        "SELECT count(*),sum(input_tokens) FROM extraction_attempts WHERE stage='relationships' AND outcome='completed'",
      ),
      '6|600',
    );
    assert.equal(
      await sql(`SELECT attempt,relationship_attempt,status,relationship_status,
      jsonb_array_length(result->'items')>0 FROM extraction_runs WHERE meeting_id='m-005'`),
      '1|1|completed|completed|t',
    );
    const report = JSON.parse(await evaluate());
    assert.equal(report.passed, false);
    assert.equal(report.meetings, 12);
    assert.equal(report.items, 108);
    assert.equal(report.checks.citations.failures.length, 0);
    assert.equal(report.usage.unsuccessfulTokens, 150);
    assert.equal(
      report.usage.total,
      Number(
        await sql(
          'SELECT sum(input_tokens + output_tokens) FROM extraction_attempts',
        ),
      ),
    );
    // Simulate a process killed mid-run, then confirm only the abandoned job is reclaimed.
    await sql(`
      UPDATE extraction_runs SET status='processing',started_at=now()-interval '2 minutes',finished_at=NULL,result=NULL
        WHERE meeting_id='m-001';
      UPDATE extraction_attempts SET outcome=NULL,updated_at=now()-interval '2 minutes'
        WHERE meeting_id='m-001' AND stage='items' AND attempt=1;
    `);
    await vi.waitFor(
      async () =>
        assert.equal(
          await sql(
            "SELECT status,attempt FROM extraction_runs WHERE meeting_id='m-001'",
          ),
          'completed|2',
        ),
      { interval: 400, timeout: 9000 },
    );
    assert.equal(
      await sql(`SELECT outcome,input_tokens FROM extraction_attempts
       WHERE meeting_id='m-001' AND stage='items' ORDER BY attempt`),
      'interrupted|100\ncompleted|100',
    );
    assert.equal(
      await sql(
        "SELECT sum(jsonb_array_length(result->'items')) FROM extraction_runs",
      ),
      '108',
    );

    await compose('restart', 'app');
    await compose('up', '--wait', '--no-deps', 'app');
    assert.equal(
      await sql(
        "SELECT count(*),sum(attempt) FROM extraction_runs WHERE status='completed'",
      ),
      '12|14',
    );
  },
);

test(
  'manages shared work, prerequisite overrides and cancellation without changing deadlines',
  { timeout: 60000 },
  async () => {
    const base =
      'http://' +
      (await compose('port', 'app', '3000')) +
      '/api/organizations/org-tilleul/users/';
    const get = async (path) => {
      const response = await fetch(base + path);
      assert.equal(response.status, 200, path);
      return response.json();
    };
    const read = (id, user = 'u-102') => get(user + '/items/' + id);
    const write = async (path, body) =>
      (
        await fetch(base + path, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        })
      ).status;
    const change = (user, item, status, override = []) =>
      write(user + '/items/' + item.id + '/status', {
        version: item.version,
        status,
        override,
      });
    const links = () => get('u-102/meetings/m-002/relationships');
    const dependency = async () =>
      (await links()).find((r) => r.kind === 'BLOCKS');
    const link = await vi.waitFor(
      async () => {
        const dep = await dependency();
        assert.equal(dep?.dependency, 'waiting');
        return dep;
      },
      { interval: 400, timeout: 30000 },
    );
    const first = await read(link.source.itemId);
    const second = await read(link.target.itemId, 'u-103');
    const override = [{ id: first.id, version: first.version }];
    assert.equal(first.work.status, 'open');
    assert.equal(second.work.canComplete, true);
    assert.equal(second.work.canCancel, false);
    assert.equal(second.work.blockers[0].id, first.id);
    assert.equal(await change('u-104', second, 'completed'), 404);
    assert.equal(await change('u-103', second, 'cancelled'), 404);
    assert.equal(await change('u-103', second, 'completed'), 409);
    assert.equal(await change('u-103', second, 'completed', true), 400);
    assert.equal((await read(second.id)).history.length, 0);
    assert.equal(await change('u-103', second, 'completed', override), 204);
    const done = await read(second.id);
    assert.equal(done.work.status, 'completed');
    assert.equal(
      done.work.changedAt,
      (await read(second.id, 'u-103')).work.changedAt,
    );
    assert.equal(done.deadline, second.deadline);
    assert.equal(done.history.length, 1);
    assert.equal(done.history[0].actor, 'Inès Benali');
    assert.equal(done.history[0].at, done.work.changedAt);
    assert.deepEqual(done.history[0].transition, {
      from: 'open',
      to: 'completed',
      override: true,
    });
    assert.equal((await read(first.id)).work.status, 'open');
    assert.equal(await change('u-103', second, 'open'), 409);
    assert.equal(await change('u-103', done, 'open'), 204);
    assert.equal(await change('u-102', first, 'completed'), 204);
    assert.equal((await dependency()).dependency, 'satisfied');
    const waiting = await read(second.id);
    assert.equal(waiting.work.status, 'open');
    assert.deepEqual(waiting.work.blockers, []);
    assert.equal(await change('u-102', await read(first.id), 'open'), 204);
    assert.equal((await dependency()).dependency, 'waiting');
    assert.equal(await change('u-103', waiting, 'completed', override), 409);
    assert.equal(await change('u-102', await read(first.id), 'cancelled'), 204);
    const paused = await dependency();
    assert.equal(paused.dependency, 'cancelled');
    assert.equal(paused.canDismiss, true);
    assert.equal(paused.canAccept, false);
    assert.deepEqual((await read(second.id)).work.blockers, []);
    assert.equal((await read(second.id)).deadline, second.deadline);
    assert.equal(await change('u-102', await read(first.id), 'open'), 204);
    assert.equal((await dependency()).dependency, 'waiting');
    const grant = base + 'u-102/items/' + second.id + '/shares/u-105';
    assert.equal((await fetch(grant, { method: 'PUT' })).status, 204);
    const shared = await read(second.id, 'u-105');
    assert.deepEqual(shared.work.blockers, []);
    assert.equal(shared.work.proposal, null);
    assert.equal(await change('u-105', shared, 'completed'), 404);
    assert.equal((await fetch(grant, { method: 'DELETE' })).status, 204);
    assert.equal(await change('u-102', await read(first.id), 'completed'), 204);
    assert.equal(
      await write('u-102/items/' + second.id, {
        version: waiting.version,
        assignees: ['Inès Benali', 'Théo Marchand'],
      }),
      204,
    );
    const joint = await read(second.id, 'u-104');
    assert.equal(joint.work.canComplete, true);
    const results = await Promise.all(
      ['u-103', 'u-104'].map((user) => change(user, joint, 'completed')),
    );
    assert.deepEqual(
      results.sort((a, b) => a - b),
      [204, 409],
    );
    const complete = await read(second.id);
    assert.equal(complete.history[0].transition.override, false);
    assert.equal(
      complete.work.changedAt,
      (await read(second.id, 'u-104')).work.changedAt,
    );
    assert.equal(await change('u-102', complete, 'open'), 204);
    assert.equal(await change('u-102', await read(first.id), 'open'), 204);
    const original = await get('u-103/meetings/m-001/extraction');
    const questionnaire = original.items[3];
    assert.equal(questionnaire.work.status, 'open');
    assert.equal(questionnaire.work.proposal.status, 'completed');
    assert.equal(await change('u-103', questionnaire, 'completed'), 204);
    assert(!Object.hasOwn(original.items[0], 'work'));
    assert.equal(await change('u-102', original.items[0], 'completed'), 404);

    // A cross-meeting dependency is private before the grant and after revocation,
    // including the override recorded while both meetings were visible.
    const target = await sql(`INSERT INTO item_relations(
      organization_id,source_meeting_id,source_id,target_id,kind,evidence
    ) SELECT s.organization_id,s.meeting_id,s.id,t.id,'BLOCKS',ARRAY[1]
      FROM items s,items t WHERE s.meeting_id='m-006' AND s.position=1
        AND t.meeting_id='m-002' AND t.position=2 RETURNING target_id`);
    assert.deepEqual((await read(target)).work.blockers, []);
    await sql(
      "INSERT INTO meeting_shares(organization_id,meeting_id,user_id) VALUES('org-tilleul','m-006','u-102')",
    );
    try {
      const visible = await read(target);
      assert.equal(visible.work.blockers.length, 1);
      const acknowledged = visible.work.blockers.map(({ id, version }) => ({
        id,
        version,
      }));
      assert.equal(
        await change('u-102', visible, 'completed', acknowledged),
        204,
      );
      assert.equal((await read(target)).history[0].transition.override, true);
    } finally {
      await sql(
        "DELETE FROM meeting_shares WHERE user_id='u-102' AND meeting_id='m-006'",
      );
    }
    const hidden = await read(target);
    assert.equal(hidden.history[0].transition.override, false);
    assert.equal(await change('u-102', hidden, 'open'), 204);
    assert.deepEqual((await read(target)).work.blockers, []);
    await sql(
      "DELETE FROM item_relations WHERE source_meeting_id='m-006' AND kind='BLOCKS' AND target_id IN (SELECT id FROM items WHERE meeting_id='m-002' AND position=2)",
    );
  },
);

test(
  'traverses active chains and decision history only through authorized meetings',
  { timeout: 90000 },
  async () => {
    const base =
      'http://' +
      (await compose('port', 'app', '3000')) +
      '/api/organizations/org-tilleul/users/';
    const meeting = (id, user = 'u-102') => base + user + '/meetings/' + id;
    const get = async (url) => {
      const response = await fetch(url);
      assert.equal(response.status, 200, url);
      assert.match(response.headers.get('cache-control'), /no-store/);
      return response.json();
    };
    const published = () =>
      vi.waitFor(
        async () => {
          assert.equal(
            await sql('SELECT version=published FROM graph_outbox'),
            't',
          );
        },
        { interval: 500, timeout: 25000 },
      );
    const extraction = meeting('m-003') + '/extraction';
    await vi.waitFor(
      async () => {
        const { status } = await get(extraction);
        if (status === 'failed')
          await fetch(extraction + '/retry', { method: 'POST' });
        assert.equal(status, 'completed');
        assert.equal(
          await sql(
            "SELECT count(*) FROM extraction_runs WHERE status='completed' AND relationship_status='completed'",
          ),
          '12',
        );
      },
      { interval: 500, timeout: 35000 },
    );
    await published();
    const { items } = await get(meeting('m-001') + '/extraction');
    const first = items[4].id;
    const original = items[0].id;
    const last = (await get(meeting('m-002') + '/extraction')).items[6].id;
    const url = (id, item, user) =>
      meeting(id, user) + '/relationships/' + item + '/analysis';
    const forward = url('m-001', first);
    const reverse = url('m-002', last);
    const history = url('m-001', original);
    assert.equal((await fetch(url('m-002', first))).status, 404);
    assert.equal((await fetch(url('m-001', first, 'u-105'))).status, 404);
    const external = (await get(meeting('m-010', 'u-103') + '/extraction'))
      .items[0];
    const externalPaths = await get(url('m-010', external.id, 'u-103'));
    assert(externalPaths.some((p) => p.kind === 'outcome'));
    assert(
      externalPaths.every((p) =>
        p.steps.every((step) => step.meetingId === 'm-010'),
      ),
    );

    // Build longer chains only in this isolated database. Both ends are
    // readable but the intermediate meeting is initially private.
    await sql(`INSERT INTO item_relations(id,organization_id,source_meeting_id,source_id,target_id,kind,evidence)
      SELECT v.id,a.organization_id,a.meeting_id,a.id,b.id,v.kind,ARRAY[1]
      FROM (VALUES
        ('test-first','m-001',6,'m-006',1,'BLOCKS'),
        ('test-second','m-006',1,'m-002',6,'BLOCKS'),
        ('test-revision','m-006',2,'m-003',1,'SUPERSEDES')
      ) v(id,src,s,dst,t,kind)
      JOIN items a ON a.meeting_id=v.src AND a.position=v.s
      JOIN items b ON b.meeting_id=v.dst AND b.position=v.t`);
    try {
      await published();
      const labels = await cypher(
        'MATCH (n:Item) RETURN count(CASE WHEN n:Action THEN 1 END), count(CASE WHEN n:Decision THEN 1 END)',
      );
      assert.match(labels, /\n73, 35$/);

      // Exercise the production Cypher directly so the SQL fallback cannot
      // conceal a broken traversal or a path through a private meeting.
      const version = await sql('SELECT published FROM graph_outbox');
      const neighbors = await cypher(
        '-P',
        `{version:${version},ids:${JSON.stringify([first, items[5].id, last])}}`,
        `CALL () { ${RelationshipQuery.neighbors} } RETURN size(edges)`,
      );
      assert.match(neighbors, /\n1$/);
      const traverse = async (itemId, allowed) => {
        const result = await cypher(
          '-P',
          `{version:${version},meetingId:"m-001",itemId:"${itemId}",allowed:${JSON.stringify(allowed)}}`,
          RelationshipQuery.traversal,
        );
        return JSON.parse(result.split('\n')[1]);
      };
      const visible = ['m-001', 'm-002', 'm-003'];
      assert.equal((await traverse(first, visible)).length, 1);
      assert.equal((await get(forward)).length, 1);
      assert.equal((await get(reverse)).length, 1);
      await sql(
        "INSERT INTO meeting_shares(organization_id,meeting_id,user_id) VALUES('org-tilleul','m-006','u-102')",
      );
      const allowed = [...visible, 'm-006'];
      const edges = await traverse(first, allowed);
      assert.equal(edges.length, 4);
      assert(edges.includes('test-first') && edges.includes('test-second'));
      assert((await traverse(original, allowed)).includes('test-revision'));
      const downstream = await get(forward);
      assert.deepEqual(
        downstream.map((p) => [p.kind, p.steps.length]),
        [
          ['dependent', 1],
          ['dependent', 2],
          ['dependent', 3],
          ['dependent', 4],
        ],
      );
      assert.equal(downstream.at(-1).steps.at(-1).itemId, last);
      const upstream = await get(reverse);
      assert.equal(upstream.length, 4);
      assert(upstream.every((p) => p.kind === 'prerequisite'));
      assert.equal(upstream.at(-1).steps.at(-1).itemId, first);
      const lineage = await get(history);
      const later = lineage.filter((p) => p.kind === 'later');
      assert.deepEqual(
        later.map((p) => p.steps.at(-1).meetingId),
        ['m-003', 'm-006'],
      );
      assert(lineage.some((p) => p.kind === 'outcome' && p.steps.length === 3));
      const newest = later.at(-1).steps.at(-1).itemId;
      const earlier = await get(url('m-006', newest));
      assert(
        earlier.some(
          (p) =>
            p.kind === 'earlier' &&
            p.steps.length === 2 &&
            p.steps.at(-1).itemId === original,
        ),
      );

      await compose('pause', 'neo4j');
      try {
        assert.deepEqual(await get(forward), downstream);
        assert.deepEqual(await get(history), lineage);
      } finally {
        await compose('unpause', 'neo4j');
      }
      await sql(
        "DELETE FROM meeting_shares WHERE user_id='u-102' AND meeting_id='m-006'",
      );
      assert.equal((await get(forward)).length, 1);
      assert.equal((await get(reverse)).length, 1);
      assert(
        !(await get(history)).some((p) =>
          p.steps.some((step) => step.meetingId === 'm-006'),
        ),
      );
      assert.equal((await fetch(url('m-006', newest))).status, 404);
    } finally {
      await sql(
        "DELETE FROM meeting_shares WHERE user_id='u-102' AND meeting_id='m-006'; DELETE FROM item_relations WHERE id IN ('test-first','test-second','test-revision')",
      );
    }
  },
);

test(
  'projects evidence, gates both endpoints and reviews suggestions independently',
  { timeout: 60000 },
  async () => {
    const base =
      'http://' +
      (await compose('port', 'app', '3000')) +
      '/api/organizations/';
    const path = (user, meeting, org = 'org-tilleul') =>
      base + org + '/users/' + user + '/meetings/' + meeting + '/relationships';
    const read = async (url) => {
      const response = await fetch(url);
      assert.equal(response.status, 200, url);
      assert.match(response.headers.get('cache-control'), /no-store/);
      return response.json();
    };
    const extraction =
      base + 'org-tilleul/users/u-102/meetings/m-003/extraction';
    await vi.waitFor(
      async () => {
        // The test endpoint fails this meeting once, even when running this test alone.
        const { status } = await read(extraction);
        if (status === 'failed') {
          assert.equal(
            (await fetch(extraction + '/retry', { method: 'POST' })).status,
            202,
          );
        }
        assert.equal(status, 'completed');
        assert.equal(
          await sql(`SELECT published=version AND NOT EXISTS (
        SELECT 1 FROM extraction_runs WHERE status<>'completed' OR relationship_status<>'completed'
      ) FROM graph_outbox`),
          't',
        );
      },
      { interval: 500, timeout: 40000 },
    );
    const projected = await cypher(
      "MATCH (:Meeting {id: 'm-003'})-[:PRODUCED]->(:Decision)-[r:SUPERSEDES]->(:Decision {meetingId: 'm-001'}) RETURN count(r)",
    );
    assert.match(projected, /\n1$/);
    const third = await read(path('u-102', 'm-003'));
    const prerequisite = third.find(
      (link) => link.kind === 'BLOCKS' && link.source.meetingId === 'm-001',
    );
    assert.equal(prerequisite.evidenceMeetingId, 'm-003');
    assert.deepEqual(prerequisite.evidence, [11, 12, 13]);
    const replacement = third.find((link) => link.kind === 'SUPERSEDES');
    assert.equal(replacement.target.meetingId, 'm-001');
    assert.equal(replacement.evidenceMeetingId, 'm-003');
    assert.deepEqual(replacement.evidence, [1, 2, 3, 4]);
    assert(
      third.some(
        (link) =>
          link.kind === 'RESULTS_FROM' &&
          link.target.itemId === replacement.source.itemId,
      ),
    );
    const workshop = path('u-101', 'm-004');
    const links = await read(workshop);
    const progress = links.filter((link) => link.kind === 'UPDATES');
    assert.deepEqual(
      progress.map((link) => link.evidence),
      [
        [16, 17, 18],
        [15, 16],
      ],
    );
    assert.equal(progress[0].target.itemId, progress[1].target.itemId);
    assert(
      (await read(path('u-102', 'm-002'))).some(
        (link) =>
          link.kind === 'BLOCKS' && link.target.summary.includes('Mans'),
      ),
    );
    assert.equal((await fetch(path('u-102', 'm-010'))).status, 404);
    const external = await read(path('u-103', 'm-010'));
    assert.equal(external.length, 2);
    assert(
      external.every(
        (link) =>
          link.source.meetingId === 'm-010' &&
          link.target.meetingId === 'm-010' &&
          !link.canDismiss &&
          !link.canAccept,
      ),
    );
    assert.equal(
      (await fetch(path('u-103', 'm-010', 'org-trois-rivieres'))).status,
      404,
    );
    // The stand-up has no new actions. Its progress is visible only to readers of both meetings.
    const project = (user) => read(path(user, 'm-007', 'org-trois-rivieres'));
    const report = (await project('u-210')).find(
      (link) => link.kind === 'UPDATES' && link.source.meetingId === 'm-008',
    );
    assert.equal(
      report.target.summary,
      'Mettre à jour et transmettre le calendrier du déploiement.',
    );
    assert.match(report.reason, /verify/i);
    assert(
      !(await project('u-201')).some(
        (link) => link.source.meetingId === 'm-008',
      ),
    );
    const suggestion = links.find((link) => link.reason);
    assert.equal(
      (await fetch(workshop + '/' + suggestion.id, { method: 'DELETE' }))
        .status,
      404,
    );
    const owner = path('u-102', 'm-004');
    assert.equal(
      (await fetch(owner + '/' + suggestion.id, { method: 'PUT' })).status,
      404,
    );
    assert.equal(
      (await fetch(owner + '/' + suggestion.id, { method: 'DELETE' })).status,
      204,
    );
    assert(!(await read(owner)).some((link) => link.id === suggestion.id));
    assert.equal(
      await sql('SELECT actor_id,accepted FROM relation_reviews'),
      'u-102|f',
    );
    // Recover a stale detection lease over two legacy links. A human dismissal
    // must survive even when the provider proposes the same link again.
    await sql(`
      UPDATE item_relations SET detected_in=NULL WHERE source_meeting_id='m-004';
      INSERT INTO item_relations(id,organization_id,source_meeting_id,source_id,target_id,kind,evidence)
        SELECT 'unreviewed',s.organization_id,s.meeting_id,s.id,t.id,'RESULTS_FROM',ARRAY[63]
        FROM items s JOIN items t ON t.meeting_id=s.meeting_id
        WHERE s.meeting_id='m-004' AND s.position=2 AND t.position=1;
      UPDATE extraction_attempts SET outcome=NULL,updated_at=now()-interval '2 minutes'
        WHERE stage='relationships' AND meeting_id='m-004' AND attempt=1;
      UPDATE extraction_runs SET relationship_status='processing' WHERE meeting_id='m-004';
    `);
    await vi.waitFor(
      async () =>
        assert.equal(
          await sql(
            "SELECT outcome FROM extraction_attempts WHERE stage='relationships' AND meeting_id='m-004' ORDER BY attempt",
          ),
          'interrupted\ncompleted',
        ),
      { timeout: 10000, interval: 400 },
    );
    assert.equal(
      await sql("SELECT count(*) FROM item_relations WHERE id='unreviewed'"),
      '0',
    );
    assert.equal(
      await sql('SELECT relation_id FROM relation_reviews'),
      suggestion.id,
    );
    assert(!(await read(owner)).some((link) => link.id === suggestion.id));

    await sql(
      "DELETE FROM meeting_shares WHERE user_id='u-101' AND meeting_id='m-003'",
    );
    try {
      assert(
        !(await read(workshop)).some(
          (link) => link.source.meetingId === 'm-003',
        ),
      );
      assert.equal((await fetch(path('u-101', 'm-003'))).status, 404);
    } finally {
      await sql(
        "INSERT INTO meeting_shares(organization_id,meeting_id,user_id) VALUES('org-tilleul','m-003','u-101')",
      );
    }
    await assert.rejects(
      sql(`INSERT INTO item_relations(organization_id,source_meeting_id,source_id,target_id,kind,evidence)
 SELECT organization_id,source_meeting_id,target_id,source_id,kind,evidence FROM item_relations
 WHERE kind='BLOCKS' AND source_meeting_id='m-002'`),
      /Cyclic prerequisite/,
    );

    // Returning an action to review suspends its prerequisite, even for an
    // initially clear link. Dismissing just that link leaves the action intact.
    const week = path('u-102', 'm-002');
    const blocked = (await read(week)).find((link) => link.kind === 'BLOCKS');
    const item =
      base + 'org-tilleul/users/u-102/items/' + blocked.source.itemId;
    assert.equal(
      (
        await fetch(item, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            version: (await read(item)).version,
            review: 'pending',
          }),
        })
      ).status,
      204,
    );
    const paused = (await read(week)).find((link) => link.id === blocked.id);
    assert.equal(paused.canDismiss, true);
    assert.equal(paused.canAccept, false);
    assert.equal(
      (await fetch(week + '/' + blocked.id, { method: 'DELETE' })).status,
      204,
    );
    assert.equal((await read(item)).review, 'pending');
  },
);

test(
  'keeps link review available offline and projects accepted suggestions on recovery',
  { timeout: 120000 },
  async () => {
    const base =
      'http://' +
      (await compose('port', 'app', '3000')) +
      '/api/organizations/org-trois-rivieres/users/u-212';
    const url = base + '/meetings/m-012/relationships';
    const read = async () => {
      const response = await fetch(url);
      assert.equal(response.status, 200);
      const links = await response.json();
      assert.equal(links.length, 1);
      return links[0];
    };
    const suggestion = await vi.waitFor(read, {
      interval: 500,
      timeout: 40000,
    });
    assert.equal(suggestion.kind, 'BLOCKS');
    assert.equal(suggestion.canAccept, false);
    assert.equal(suggestion.canDismiss, true);
    // A connected but stalled driver must leave time for the SQL fallback.
    await vi.waitFor(
      async () => {
        assert.equal(
          await sql('SELECT published=version FROM graph_outbox'),
          't',
        );
      },
      { interval: 500, timeout: 20000 },
    );
    await compose('pause', 'neo4j');
    try {
      assert.deepEqual(await read(), suggestion);
    } finally {
      await compose('unpause', 'neo4j');
    }
    await compose('stop', 'neo4j');
    try {
      // The named external assignee in this imported call is missing from the roster.
      const target = base + '/items/' + suggestion.target.itemId;
      assert.equal((await (await fetch(target)).json()).review, 'pending');
      assert.equal(
        (
          await fetch(target, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              version: 1,
              review: 'confirmed',
              assignees: ['Stéphane Roche'],
            }),
          })
        ).status,
        204,
      );
      const corrected = await fetch(
        base + '/items/' + suggestion.source.itemId,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            version: 1,
            review: 'confirmed',
            assignees: ['Test reviewer'],
          }),
        },
      );
      assert.equal(corrected.status, 204);
      assert.equal((await read()).canAccept, true);
      const accept = () => fetch(url + '/' + suggestion.id, { method: 'PUT' });
      assert.equal((await accept()).status, 204);
      assert.equal((await accept()).status, 404);
      assert.equal((await read()).reason, null);
      assert.equal(
        await sql('SELECT version>published FROM graph_outbox'),
        't',
      );
    } finally {
      await compose('up', '--wait', '--wait-timeout', '60', 'neo4j');
    }
    await vi.waitFor(
      async () =>
        assert.equal(
          await sql('SELECT version=published FROM graph_outbox'),
          't',
        ),
      { interval: 500, timeout: 20000 },
    );
    const projected = await read();
    assert.equal(projected.id, suggestion.id);
    assert.equal(projected.reason, null);
    assert.equal(projected.canDismiss, false);

    // Cancelling an accepted prerequisite opens review again. A later
    // restoration must respect the explicit dismissal and retain both reviews.
    const change = (version, status) =>
      fetch(base + '/items/' + suggestion.source.itemId + '/status', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ version, status }),
      });
    assert.equal((await change(2, 'cancelled')).status, 204);
    const cancelled = await read();
    assert.equal(cancelled.dependency, 'cancelled');
    assert.equal(cancelled.canDismiss, true);
    assert.equal(cancelled.canAccept, false);
    assert.equal(
      (await fetch(url + '/' + suggestion.id, { method: 'DELETE' })).status,
      204,
    );
    assert.equal((await change(3, 'open')).status, 204);
    assert.deepEqual(await (await fetch(url)).json(), []);
    assert.equal(
      await sql("SELECT count(*) FROM relation_reviews WHERE actor_id='u-212'"),
      '2',
    );
  },
);

test(
  'corrects and shares individual items without extending meeting access',
  { timeout: 60000 },
  async () => {
    const base =
      'http://' +
      (await compose('port', 'app', '3000')) +
      '/api/organizations/';
    const viewer = (id, org = 'org-tilleul') => base + org + '/users/' + id;
    const owner = viewer('u-102'),
      recipient = viewer('u-105'),
      assignee = viewer('u-104');
    const get = async (url) => {
      const response = await fetch(url);
      assert.equal(response.status, 200, url);
      assert.match(response.headers.get('cache-control'), /no-store/);
      return response.json();
    };
    const write = async (url, method, body) =>
      (
        await fetch(url, {
          method,
          headers: body ? { 'Content-Type': 'application/json' } : {},
          body: body ? JSON.stringify(body) : undefined,
        })
      ).status;
    const source = owner + '/meetings/m-003/extraction';
    await vi.waitFor(
      async () => {
        // This test also runs alone, with the first provider call for m-003 set to fail.
        const { status } = await get(source);
        if (status === 'failed')
          assert.equal(await write(source + '/retry', 'POST'), 202);
        assert.equal(status, 'completed');
        assert.equal(await sql('SELECT count(*) FROM items'), '108');
      },
      { timeout: 35000, interval: 500 },
    );
    const { items } = await get(source);
    const [decision, action] = items;
    const link = (item) => '/items/' + item.id;
    const grant = (item) => link(item) + '/shares/u-105';
    assert.equal((await get(assignee + link(action))).canShare, true);
    assert.equal(await write(assignee + grant(decision), 'PUT'), 404);
    assert.equal(await write(assignee + grant(action), 'PUT'), 204);
    // Repeating a grant as the owner must preserve the original grantor's right to revoke.
    assert.equal(await write(owner + grant(action), 'PUT'), 204);
    assert.equal(await write(assignee + grant(action), 'DELETE'), 204);
    assert.equal((await fetch(recipient + link(action))).status, 404);
    assert.equal(
      await write(assignee + link(action), 'PATCH', {
        version: 1,
        summary: 'changed',
      }),
      404,
    );
    assert.equal(
      await write(owner + link(action) + '/shares/u-201', 'PUT'),
      400,
    );
    assert.equal(
      await write(owner + link(action), 'PATCH', { version: 1, assignees: [] }),
      400,
    );
    assert.equal(
      await write(owner + link(action), 'PATCH', { version: 1, evidence: [1] }),
      400,
    );
    assert.equal(
      await write(owner + link(decision), 'PATCH', {
        version: 1,
        assignees: ['Hugo'],
      }),
      400,
    );
    for (const patch of [
      { deadline: '2026-10-30' },
      { deadline: null },
      { assignees: [] },
    ]) {
      assert.equal(
        await write(owner + link(decision), 'PATCH', { version: 1, ...patch }),
        400,
      );
    }
    for (const patch of [
      { condition: 'If approved' },
      { timing: 'Friday' },
      { deadline: '2026-03-29T02:30' },
      { deadline: '2026-02-29' },
    ]) {
      assert.equal(
        await write(owner + link(action), 'PATCH', { version: 1, ...patch }),
        400,
      );
    }
    for (const item of [action, decision]) {
      const other = item === decision ? action : decision;
      const url = owner + link(item);
      assert.equal(
        await write(url, 'PATCH', { version: 1, summary: item.summary }),
        204,
      );
      assert.equal((await get(url)).version, 1);
      const changes = {
        version: 1,
        summary: 'Updated ' + item.type,
        ...(item.type === 'action' ? { deadline: '2026-11-05' } : {}),
      };
      const edits = await Promise.all([
        write(url, 'PATCH', changes),
        write(url, 'PATCH', changes),
      ]);
      assert.deepEqual(
        edits.sort((a, b) => a - b),
        [204, 409],
      );
      const edited = await get(url);
      assert.equal(edited.history.length, 1);
      assert.equal(edited.history[0].before.summary, item.summary);
      if (item.type === 'action') {
        assert.equal(edited.deadline, '2026-11-05T23:59');
        assert.equal(edited.history[0].before.deadline, item.deadline);
        assert.equal(edited.history[0].after.deadline, edited.deadline);
      } else {
        assert(!Object.hasOwn(edited.history[0].after, 'deadline'));
      }
      assert.deepEqual(edited.evidence, item.evidence);
      assert.equal(await write(owner + grant(item), 'PUT'), 204);
      assert.equal(await write(owner + grant(item), 'PUT'), 204);
      assert.equal((await get(url)).recipients.length, 1);
      const shared = await get(recipient + link(item));
      assert.deepEqual(await get(recipient + '/items'), [shared]);
      assert.equal(shared.canEdit, true);
      assert.equal(shared.canShare, false);
      for (const field of [
        'meetingId',
        'evidence',
        'history',
        'recipients',
        'reviewReason',
      ])
        assert(!Object.hasOwn(shared, field), field);
      for (const path of [
        link(other),
        '/meetings/m-003/extraction',
        '/meetings/m-003/transcript',
        '/meetings/m-003/relationships',
      ]) {
        assert.equal((await fetch(recipient + path)).status, 404);
      }
      assert.equal(
        (await fetch(viewer('u-105', 'org-trois-rivieres') + link(item)))
          .status,
        404,
      );
      assert.equal(
        await write(recipient + link(item) + '/shares/u-106', 'PUT'),
        404,
      );
      assert.equal(
        await write(recipient + link(item), 'PATCH', {
          version: 2,
          review: 'dismissed',
        }),
        400,
      );
      const patch = { version: 2, summary: 'Corrected by recipient' };
      if (item.type === 'action') {
        patch.assignees = ['Sophie Garnier'];
        patch.deadline = null;
      }
      assert.equal(await write(recipient + link(item), 'PATCH', patch), 204);
      assert.equal((await get(recipient + link(item))).canShare, false);
      const current = (await get(source)).items.find(
        (row) => row.id === item.id,
      );
      assert.equal(current.summary, patch.summary);
      if (item.type === 'action') assert.equal(current.deadline, null);
      assert.equal(current.history[0].actor, 'Sophie Garnier');
      assert.equal(current.history.length, 2);
      if (item.type === 'action') {
        // Adding a second name must not authorize the editor's earlier self-assignment.
        assert.equal(
          await write(url, 'PATCH', {
            version: 3,
            assignees: ['Sophie Garnier', 'Another person'],
          }),
          204,
        );
        assert.equal((await get(recipient + link(item))).canShare, false);
      }
      assert.equal(await write(owner + grant(item), 'DELETE'), 204);
      assert.deepEqual(await get(recipient + '/items'), []);
      assert.equal((await fetch(recipient + link(item))).status, 404);
      assert.equal(
        await write(recipient + link(item), 'PATCH', {
          version: 3,
          summary: 'denied',
        }),
        404,
      );
    }
    // Revoking an item grant must leave independent meeting readership intact.
    const participant = viewer('u-103');
    const decisionGrant = owner + link(decision) + '/shares/u-103';
    assert.equal(await write(decisionGrant, 'PUT'), 204);
    assert.equal((await get(participant + link(decision))).canEdit, true);
    assert.equal(await write(decisionGrant, 'DELETE'), 204);
    const readOnly = await get(participant + link(decision));
    assert.equal(readOnly.canEdit, false);
    assert.deepEqual(readOnly.evidence, decision.evidence);
    const pendingOwner = viewer('u-210', 'org-trois-rivieres');
    const pending = (
      await get(pendingOwner + '/meetings/m-011/extraction')
    ).items.find((item) => item.review === 'pending');
    assert.equal(
      await write(pendingOwner + link(pending), 'PATCH', {
        version: 1,
        review: 'confirmed',
      }),
      400,
    );
    assert.equal(
      await write(pendingOwner + link(pending), 'PATCH', {
        version: 1,
        review: 'confirmed',
        assignees: ['Julien Petit'],
      }),
      204,
    );
    assert.equal((await get(pendingOwner + link(pending))).review, 'confirmed');
    const external = await get(viewer('u-103') + '/meetings/m-010/extraction');
    assert(
      external.items.every(
        (item) => !item.canEdit && !item.canShare && item.evidence.length,
      ),
    );
    await compose('restart', 'app');
    await compose('up', '--wait', '--no-deps', 'app');
    const restarted =
      'http://' +
      (await compose('port', 'app', '3000')) +
      '/api/organizations/org-tilleul/users/';
    assert.equal((await get(restarted + 'u-102' + link(action))).version, 4);
    assert.deepEqual(await get(restarted + 'u-105/items'), []);
  },
);

test(
  'Compose migrates and seeds on startup without overwriting changes on restart',
  { timeout: 60_000 },
  async () => {
    const migrations = Number(await sql('SELECT count(*) FROM migrations'));
    assert.equal(migrations, 9);
    assert.equal(
      await sql(`
    SELECT (SELECT count(*) FROM organizations), (SELECT count(*) FROM users),
      (SELECT count(*) FROM meetings), (SELECT count(*) FROM meeting_participants),
      (SELECT count(*) FROM meeting_shares), (SELECT count(DISTINCT meeting_id) FROM transcript_turns),
      (SELECT count(*) FROM transcript_turns)
  `),
      '2|22|12|44|11|12|1435',
    );
    const recipients =
      "SELECT user_id FROM meeting_shares WHERE meeting_id = 'm-010' ORDER BY user_id";
    assert.equal(await sql(recipients), 'u-103\nu-201');
    await assert.rejects(
      sql(`INSERT INTO meeting_participants (organization_id, meeting_id, user_id)
        VALUES ('org-trois-rivieres', 'm-010', 'u-103')`),
      /foreign key constraint/,
    );
    await assert.rejects(
      sql(`INSERT INTO meeting_shares (organization_id, meeting_id, user_id)
        VALUES ('org-tilleul', 'm-010', 'u-102')`),
      /foreign key constraint/,
    );
    await assert.rejects(
      sql(`INSERT INTO meeting_shares (organization_id, meeting_id, user_id)
        VALUES ('org-trois-rivieres', 'm-010', 'unknown')`),
      /foreign key constraint/,
    );

    // Exercise the populated v1 upgrade, including a manual deadline and a cleared one.
    const identities =
      "SELECT id,version FROM items WHERE meeting_id='m-001' ORDER BY position";
    await vi.waitFor(
      async () => assert.equal((await sql(identities)).split('\n').length, 10),
      { timeout: 15000, interval: 500 },
    );
    const before = await sql(identities);
    await db('revert');
    await db('revert');
    await db('revert');
    await sql(`
      UPDATE extraction_runs SET provider='simulated-v1',
        result=jsonb_set(jsonb_set(result,'{items,3,timing}','"Thursday"'),'{items,6,timing}','"Wednesday"')
      WHERE meeting_id='m-001';
      UPDATE items SET fields=fields || jsonb_build_object('timing',CASE position
        WHEN 4 THEN 'Thursday' WHEN 5 THEN '2026-11-02T10:15' ELSE NULL END)
      WHERE meeting_id='m-001' AND position IN (4,5,7);
    `);
    await db('migrate');
    assert.equal(await sql(identities), before);
    assert.equal(
      await sql(`
      SELECT position, coalesce(to_char(deadline AT TIME ZONE 'Europe/Paris','YYYY-MM-DD HH24:MI'),'none')
      FROM items WHERE meeting_id='m-001' AND position IN (4,5,7) ORDER BY position
    `),
      '4|2026-10-08 23:59\n5|2026-11-02 10:15\n7|none',
    );

    // Keep only the initial schema to simulate an installation without external sharing.
    for (let i = 1; i < migrations; i++) await db('revert');
    assert.equal(await sql(recipients), 'u-201');
    await db('migrate');
    assert.equal(await sql('SELECT count(*) FROM extraction_runs'), '12');
    assert.equal(await sql(recipients), 'u-103\nu-201');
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
    const base = 'http://' + (await compose('port', 'app', '3000'));
    const afterRevocation = await fetch(
      base + '/api/organizations/org-trois-rivieres/users/u-201/meetings',
    );
    assert.deepEqual(
      (await afterRevocation.json()).map(({ id }) => id),
      ['m-007'],
    );
    const revoked = await fetch(afterRevocation.url + '/m-010/transcript');
    assert.equal(revoked.status, 404);
    const external =
      base + '/api/organizations/org-tilleul/users/u-103/meetings';
    const remaining = await (await fetch(external)).json();
    assert.equal(remaining.length, 4);
    assert(!remaining.some((meeting) => meeting.id === 'm-010'));
    assert.equal((await fetch(external + '/m-010/transcript')).status, 404);
    assert.equal((await fetch(external + '/m-010/extraction')).status, 404);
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
    assert.equal(await sql(recipients), '');
    for (let i = 0; i < migrations; i++) await db('revert');
    assert.equal(
      await sql(
        'SELECT tablename FROM pg_tables WHERE schemaname = current_schema()',
      ),
      'migrations',
    );
    assert.match(await db('status'), /\[ \] InitialMeetings/);
    await db('migrate');
    assert.equal(await sql('SELECT count(*) FROM meetings'), '0');

    // Replay the public demo on an empty schema, without calling the provider.
    const demo = (...args) =>
      compose(
        'exec',
        '-T',
        '-e',
        'EXTRACTION_PROVIDER=demo',
        'app',
        'node',
        'dist/main.js',
        ...args,
      );
    assert.match(await demo('db:seed'), /Inserted 12 of 12/);
    const report = JSON.parse(await demo('evaluate'));
    assert.equal(report.meetings, 12);
    assert.equal(report.items, 108);
    assert.equal(report.links, 41);
    assert.equal(report.checks.relationships.passed, 9);
    assert.equal(report.usage.attempts, 0);
    const originalIds = await sql(identities);
    assert.match(await demo('db:seed'), /Inserted 0 of 12/);
    assert.equal(await sql(identities), originalIds);
    assert.equal(await sql(recipients), 'u-103\nu-201');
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
    assert.match(html, /Organization/);
    assert.match(html, /Meetings/);
    assert.doesNotMatch(html, /type="search"|role="search"|Search meetings/i);
    const statusPage = await fetch(base + '/health');
    assert.equal(statusPage.status, 200);
    assert.match(await statusPage.text(), /Health checks/);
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
