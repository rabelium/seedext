export function serveWeb(
  http: { host: string; port: number },
  apiOrigin: string,
): Promise<{ close(): Promise<void> }>;
