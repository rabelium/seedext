import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import {
  Activity,
  ArrowUpRight,
  Check,
  CircleAlert,
  LoaderCircle,
  Network,
  Pause,
  Play,
  RefreshCw,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export const Route = createFileRoute('/')({ component: StatusPage });

const checks = [
  { path: 'live', name: 'API liveness', icon: Activity, expected: 'ok' },
  {
    path: 'ready',
    name: 'Service readiness',
    icon: Network,
    expected: 'ready',
  },
] as const;

async function measure(check: (typeof checks)[number]) {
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

function StatusPage() {
  const [automatic, setAutomatic] = useState(true);
  const { data, dataUpdatedAt, isFetching, refetch } = useQuery({
    queryKey: ['health'],
    queryFn: () => Promise.all(checks.map(measure)),
    refetchInterval: automatic ? 30_000 : false,
    refetchOnWindowFocus: automatic,
    refetchOnReconnect: automatic,
  });
  const healthy = data?.every((result) => result.ok);
  const StatusIcon = !data ? LoaderCircle : healthy ? Check : CircleAlert;

  return (
    <>
      <header className="bg-navy text-primary-foreground border-b border-white/10">
        <div className="mx-auto flex h-17 max-w-5xl items-center justify-between px-5 sm:px-10">
          <img
            src="/seedext-logo.svg"
            alt="Seedext"
            width={166}
            height={25}
            className="h-auto w-32 sm:w-40"
          />
          <Button
            variant="ghost"
            size="sm"
            aria-pressed={automatic}
            aria-label="Auto-refresh"
            onClick={() => setAutomatic(!automatic)}
            className="text-primary-foreground/90 hover:bg-white/10 hover:text-ice focus-visible:ring-ice dark:hover:bg-white/10"
          >
            {automatic ? <Pause /> : <Play />}
            {automatic ? 'Pause updates' : 'Resume updates'}
          </Button>
        </div>
      </header>
      <main className="mx-auto max-w-[840px] px-5 pt-10 sm:px-10 sm:pt-18">
        <div className="mb-6 flex items-center justify-between gap-3">
          <h1 className="text-[1.65rem] font-semibold tracking-[-0.045em] sm:text-4xl">
            System status
          </h1>
          <Button
            className="rounded-full px-4 has-[>svg]:px-4"
            disabled={isFetching}
            onClick={() => void refetch()}
          >
            <RefreshCw
              className={cn(isFetching && 'motion-safe:animate-spin')}
            />
            Refresh
          </Button>
        </div>
        <section
          role="status"
          className={cn(
            'relative flex min-h-36 items-center gap-4 overflow-hidden rounded-2xl border px-5 py-7 sm:px-8',
            healthy === false
              ? 'border-destructive/25 bg-destructive/10 text-error-foreground'
              : 'border-primary/20 bg-linear-to-r from-banner via-banner to-banner-end text-banner-foreground dark:border-sky-blue/20',
          )}
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 310 160"
            fill="none"
            className={cn(
              'pointer-events-none absolute -right-1 bottom-0 hidden h-full w-[40%] opacity-40 sm:block',
              healthy !== false && 'text-wave',
            )}
            preserveAspectRatio="none"
          >
            {Array.from({ length: 28 }, (_, i) => (
              <path
                key={i}
                stroke="currentColor"
                strokeWidth="0.7"
                d={`M0 ${177 + i * 2} C110 ${168 - i * 6} 156 ${-54 + i * 10} 320 ${58 - i * 3}`}
              />
            ))}
          </svg>
          <span
            className={cn(
              'grid size-11 shrink-0 place-items-center rounded-full ring-6 sm:size-12',
              healthy === false
                ? 'bg-error-foreground text-background ring-destructive/15'
                : 'bg-primary text-primary-foreground ring-primary/10 dark:bg-ice dark:text-navy dark:ring-sky-blue/15',
            )}
          >
            <StatusIcon
              strokeWidth={2.5}
              className={cn(!data && 'motion-safe:animate-spin')}
            />
          </span>
          <div className="relative">
            <h2 className="text-lg font-semibold tracking-tight sm:text-xl">
              {!data
                ? 'Checking services…'
                : healthy
                  ? 'All systems operational'
                  : 'Service disruption'}
            </h2>
            <p className="mt-1 text-sm opacity-80">
              {data
                ? 'Last checked at ' +
                  new Date(dataUpdatedAt).toLocaleTimeString()
                : 'Waiting for the API'}
            </p>
          </div>
        </section>

        <h2 className="mt-10 mb-3 text-lg font-semibold tracking-tight">
          Health checks
        </h2>
        <ul className="divide-y overflow-hidden rounded-2xl border bg-card text-card-foreground">
          {checks.map(({ path, name, icon: Icon }, index) => {
            const result = data?.[index];
            const url = '/api/health/' + path;
            return (
              <li
                key={path}
                className="flex items-center gap-3 p-4 sm:gap-5 sm:p-6"
              >
                <span className="hidden size-10 place-items-center rounded-xl bg-secondary text-secondary-foreground sm:grid">
                  <Icon className="size-5" />
                </span>
                <div className="mr-auto">
                  <h3 className="font-medium tracking-tight">{name}</h3>
                  <a
                    className="mt-1 inline-flex items-center gap-1 font-mono text-xs text-muted-foreground hover:text-secondary-foreground hover:underline focus-visible:outline-ring"
                    href={url}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {url} <ArrowUpRight className="size-3.5" />
                  </a>
                </div>
                <div className="flex flex-col-reverse items-end gap-1 sm:flex-row sm:items-center sm:gap-6">
                  <span className="text-xs text-muted-foreground tabular-nums sm:text-sm">
                    {result?.ms == null ? '—' : result.ms + ' ms'}
                  </span>
                  <span
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium',
                      !result
                        ? 'bg-muted text-muted-foreground'
                        : result.ok
                          ? 'bg-success/10 text-success-foreground'
                          : 'bg-destructive/10 text-error-foreground',
                    )}
                  >
                    <span className="size-1.5 rounded-full bg-current" />
                    {!result
                      ? 'Checking'
                      : result.ok
                        ? 'Healthy'
                        : 'Unavailable'}
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
        <p className="mt-4 mb-8 text-sm text-muted-foreground">
          {automatic ? 'Updates every 30 seconds' : 'Automatic updates paused'}
        </p>
      </main>
    </>
  );
}
