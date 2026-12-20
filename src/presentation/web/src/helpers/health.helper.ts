export class HealthHelper {
  static async measure(
    this: void,
    check: { path: string; expected: string },
  ): Promise<{ ok: boolean; ms: number | null }> {
    const start = performance.now();
    try {
      const response = await fetch('/api/health/' + check.path, {
        cache: 'no-store',
        signal: AbortSignal.timeout(5000),
      });
      const data = await response.json();
      return {
        ok: response.ok && data.status === check.expected,
        ms: Math.round(performance.now() - start),
      };
    } catch {
      return { ok: false, ms: null };
    }
  }
}
