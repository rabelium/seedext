import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { json } from 'node:stream/consumers';
import { setTimeout as delay } from 'node:timers/promises';
import references from './responses.json' with { type: 'json' };

// Isolated HTTP double. Exercise the real transport, chunking, error handling
// and validation without a credential or any connection to OpenAI.
let failOnce = true;
createServer(async (req, res) => {
  try {
    assert.equal(req.url, '/v1/responses');
    assert.equal(req.headers.authorization, 'Bearer test-key');
    const body = await json(req);
    assert.equal(body.model, 'test-model');
    assert.equal(body.store, false);
    assert.equal(body.text.format.strict, true);
    const input = JSON.parse(body.input);
    const detection = body.text.format.name === 'meeting_relationships';
    const { prior, turns, localStart } = input;
    const [id, reference] = Object.entries(references).find(([, record]) =>
      detection
        ? new Date(record.startedAt).toISOString() === input.startedAt
        : record.startedAt.slice(0, 16).replace('T', ' ') === localStart,
    );
    const positions = new Set(turns.map(([n]) => n));
    const links = [];
    const items = [];
    const combined =
      !detection && Object.hasOwn(body.text.format.schema.properties, 'links');
    if (!detection) {
      assert(input.history.length <= 20);
      if (['m-005', 'm-006', 'm-010', 'm-011'].includes(id))
        assert.equal(input.history.length, 0);
      if (id === 'm-004' && turns[0][0] > 1)
        assert.equal(input.profile.overview, 'Weekly review');
    }
    if (detection || combined) {
      assert(!body.input.includes('org-'));
      assert(!body.input.includes('u-10'));
      const byTime = new Map(
        Object.entries(references).map(([key, r]) => [
          new Date(r.startedAt).toISOString(),
          key,
        ]),
      );
      const history = new Map(
        detection
          ? input.history.map((h) => [byTime.get(h.startedAt), h.items])
          : [...Map.groupBy(input.history, (row) => byTime.get(row[5]))],
      );
      if (id === 'm-005') assert.equal(history.size, 0);
      if (id === 'm-003')
        assert.deepEqual(
          [...history.keys()].sort((a, b) => a.localeCompare(b)),
          ['m-001', 'm-002', 'm-004'],
        );
      if (id === 'm-008') assert.deepEqual([...history.keys()], ['m-007']);
      // Respond using the same request-local references as a real model.
      const priorRef = (key, index) =>
        history
          .get(key)
          .find(
            (row) => row[2] === references[key].items[index - 1].summary,
          )[0];
      const emit = (kind, source, target, evidence, extra = {}) => {
        assert(evidence.every((n) => positions.has(n)));
        links.push({
          kind,
          source,
          target,
          evidence,
          reason: null,
          observation: null,
          proposal: null,
          ...extra,
        });
      };
      if (id === 'm-001') {
        emit('RESULTS_FROM', 2, 1, [6, 8]);
        emit('BLOCKS', 5, 6, [18, 19]);
      }
      if (id === 'm-002') {
        emit('BLOCKS', 6, 7, [19, 21, 22]);
        emit('UPDATES', null, priorRef('m-001', 4), [1, 2], {
          observation: 'Questionnaire envoyé jeudi.',
          proposal: 'completed',
        });
        emit('UPDATES', null, priorRef('m-004', 32), [16, 17, 18], {
          observation: 'Inès rédige le compte rendu.',
        });
      }
      if (id === 'm-003') {
        emit('SUPERSEDES', 1, priorRef('m-001', 1), [1, 2, 3, 4]);
        emit('RESULTS_FROM', 2, 1, [3, 7, 8]);
        emit('BLOCKS', priorRef('m-001', 7), 4, [11, 12, 13]);
        emit('UPDATES', null, priorRef('m-004', 32), [15, 16], {
          observation: 'Inès a repris la moitié de l’enregistrement.',
        });
      }
      if (id === 'm-004')
        emit('RESULTS_FROM', 11, 10, [488, 489, 490, 491], {
          reason: 'Verify this commitment.',
        });
      // A syntactically valid reference to an absent historical item must
      // fall back to standalone linking without losing the meeting's items.
      if (combined && id === 'm-005')
        emit('UPDATES', null, 101, [1], { observation: 'Missing target.' });
      // A later decision has its own open work at the end of the lineage.
      if (id === 'm-006') emit('RESULTS_FROM', 3, 2, [8, 9, 10, 11]);
      if (id === 'm-008') {
        const [schedule] = history
          .get('m-007')
          .find(([, , summary]) =>
            summary.includes('calendrier du déploiement'),
          );
        emit('UPDATES', null, schedule, [5, 6], {
          observation: 'Julien travaille sur le planning.',
          reason: 'Verify the revised schedule.',
        });
      }
      if (id === 'm-010') {
        emit('RESULTS_FROM', 2, 1, [4, 5]);
        emit('RESULTS_FROM', 8, 7, [20, 21, 22]);
      }
      if (id === 'm-012')
        emit('BLOCKS', 3, 2, [15, 16, 18], {
          reason: 'Check the unidentified sender.',
        });
    }
    if (!detection) {
      for (const entry of reference.items) {
        if (!entry.evidence.some((n) => positions.has(n))) continue;
        const previous = prior.find(
          (candidate) => candidate.summary === entry.summary,
        );
        const evidence = entry.evidence.filter(
          (n) => positions.has(n) || previous?.evidence.includes(n),
        );
        items.push({ ...entry, evidence, replaces: previous?.number ?? null });
      }
      // Live providers may change summary wording and return a different order.
      if (id === 'm-007') {
        items[1].summary =
          'Mettre à jour et transmettre le calendrier du déploiement.';
        items.reverse();
      }
    }
    const incomplete = !detection && id === 'm-003' && failOnce;
    if (incomplete) failOnce = false;
    if (id === 'm-003') await delay(400);
    res.setHeader('content-type', 'application/json');
    res.end(
      JSON.stringify({
        status: incomplete ? 'incomplete' : 'completed',
        output: [
          {
            type: 'message',
            role: 'assistant',
            content: [
              {
                type: 'output_text',
                text: JSON.stringify(
                  detection
                    ? { links }
                    : {
                        items,
                        withdrawn: [],
                        ...(combined ? { links } : {}),
                        profile: {
                          overview: 'Weekly review',
                          topics: ['Planning'],
                          entities: [],
                        },
                      },
                ),
              },
            ],
          },
        ],
        usage: {
          input_tokens: 100,
          output_tokens: 50,
          input_tokens_details: { cached_tokens: 10 },
          output_tokens_details: { reasoning_tokens: 5 },
        },
      }),
    );
  } catch (error) {
    console.error(error.name);
    res.writeHead(400).end();
  }
}).listen(8080);
