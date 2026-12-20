import start, { createServerEntry } from '@tanstack/react-start/server-entry';
import { forwardToApi } from './lib/gateway.server';

export default createServerEntry({
  fetch(request, options) {
    const { pathname } = new URL(request.url);
    if (
      pathname.startsWith('/api/') ||
      pathname === '/health/live' ||
      pathname === '/health/ready'
    ) {
      return forwardToApi(request, options.context.apiOrigin);
    }
    return start.fetch(request, options);
  },
});
