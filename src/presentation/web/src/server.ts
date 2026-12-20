import start, { createServerEntry } from '@tanstack/react-start/server-entry';
import { GatewayHelper } from './helpers/index.js';

export default createServerEntry({
  fetch(request, options) {
    const { pathname } = new URL(request.url);
    if (
      pathname.startsWith('/api/') ||
      pathname === '/health/live' ||
      pathname === '/health/ready'
    ) {
      return GatewayHelper.forwardToApi(request, options.context.apiOrigin);
    }
    return start.fetch(request, options);
  },
});
