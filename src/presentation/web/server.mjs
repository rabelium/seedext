import { join } from 'node:path';
import { serve } from 'srvx';
import { staticMiddleware } from 'srvx/static';
import start from './dist/server/server.js';

export function serveWeb({ host, port }, apiOrigin) {
  const server = serve({
    hostname: host,
    port,
    gracefulShutdown: false,
    middleware: [
      staticMiddleware({ dir: join(import.meta.dirname, 'dist/client') }),
    ],
    fetch: (request) => start.fetch(request, { context: { apiOrigin } }),
  });
  return server.ready();
}
