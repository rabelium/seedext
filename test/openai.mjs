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
    const { prior, turns, localStart } = JSON.parse(body.input);
    const [id, reference] = Object.entries(references).find(
      ([, record]) =>
        record.startedAt.slice(0, 16).replace('T', ' ') === localStart,
    );
    const positions = new Set(turns.map(([n]) => n));
    const items = [];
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
    const incomplete = id === 'm-003' && failOnce;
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
                text: JSON.stringify({ items, withdrawn: [] }),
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
