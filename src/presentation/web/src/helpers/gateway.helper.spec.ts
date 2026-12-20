import { afterEach, expect, test, vi } from 'vitest';
import { GatewayHelper } from './gateway.helper.js';

const origin = 'http://127.0.0.1:49152';
afterEach(() => vi.unstubAllGlobals());

test('forwards the API request body, query and credentials to Nest', async () => {
  const request = new Request('https://web.test/api/items?limit=2', {
    method: 'POST',
    headers: {
      authorization: 'Bearer test',
      'content-type': 'application/json',
      'x-forwarded-host': 'untrusted.test',
    },
    body: '{"id":7}',
  });
  const upstream = vi.fn<typeof fetch>(async () =>
    Response.json({ id: 7 }, { status: 201 }),
  );
  vi.stubGlobal('fetch', upstream);
  const response = await GatewayHelper.forwardToApi(request, origin);
  const [url, options] = upstream.mock.calls[0];
  const sent = new Request(url, options);
  expect(sent.url).toBe(origin + '/items?limit=2');
  expect(sent.method).toBe('POST');
  expect(sent.headers.get('authorization')).toBe('Bearer test');
  expect(sent.headers.has('x-forwarded-host')).toBe(false);
  expect(await sent.json()).toEqual({ id: 7 });
  expect(response.status).toBe(201);
  expect(await response.json()).toEqual({ id: 7 });
});

test('keeps the upstream fixed and reports connection failures', async () => {
  const upstream = vi.fn().mockRejectedValue(new Error('connection refused'));
  vi.stubGlobal('fetch', upstream);
  const response = await GatewayHelper.forwardToApi(
    new Request('https://web.test/api//other.test/path'),
    origin,
  );
  expect((upstream.mock.calls[0][0] as URL).origin).toBe(origin);
  expect(response.status).toBe(502);
  expect(await response.json()).toEqual({ message: 'API unavailable' });
});
