const forwarded = [
  'accept',
  'accept-language',
  'authorization',
  'content-type',
  'cookie',
  'if-match',
  'if-none-match',
  'idempotency-key',
  'last-event-id',
  'origin',
];

export class GatewayHelper {
  static async forwardToApi(
    request: Request,
    apiOrigin: string,
  ): Promise<Response> {
    const incoming = new URL(request.url);
    // Assign the path separately so even a path beginning with // stays on loopback.
    const target = new URL(apiOrigin);
    target.pathname = incoming.pathname.replace(/^\/api\//, '/');
    target.search = incoming.search;
    const headers = new Headers();
    for (const name of forwarded) {
      const value = request.headers.get(name);
      if (value !== null) headers.set(name, value);
    }
    headers.set('accept-encoding', 'identity');

    try {
      const upstream = await fetch(target, {
        method: request.method,
        headers,
        body: request.body,
        duplex: 'half',
        signal: request.signal,
        redirect: 'manual',
      } as RequestInit);
      const outgoing = new Headers(upstream.headers);
      for (const name of [
        'connection',
        'keep-alive',
        'transfer-encoding',
        'content-encoding',
        'content-length',
      ]) {
        outgoing.delete(name);
      }
      return new Response(upstream.body, {
        status: upstream.status,
        headers: outgoing,
      });
    } catch {
      return Response.json({ message: 'API unavailable' }, { status: 502 });
    }
  }
}
