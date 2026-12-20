import {
  HeadContent,
  Link,
  Scripts,
  createRootRoute,
} from '@tanstack/react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { Activity, CalendarDays } from 'lucide-react';
import stylesheet from '../styles.css?url';

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'color-scheme', content: 'light dark' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: 'Meetings · Seedext' },
    ],
    links: [
      { rel: 'stylesheet', href: stylesheet },
      { rel: 'icon', href: '/favicon.png', type: 'image/png' },
    ],
  }),
  shellComponent: Document,
  notFoundComponent: () => (
    <main className="mx-auto max-w-xl p-10">
      <h1 className="mb-4 text-2xl font-semibold">Page not found</h1>
      <Link to="/" className="underline">
        Back to meetings
      </Link>
    </main>
  ),
});

function Document({ children }: { children: ReactNode }) {
  const [queryClient] = useState(() => new QueryClient());
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        <QueryClientProvider client={queryClient}>
          <header className="bg-navy text-primary-foreground">
            <div className="mx-auto flex h-17 max-w-6xl items-center justify-between gap-4 px-5 sm:px-10">
              <Link to="/" aria-label="Seedext home">
                <img
                  src="/seedext-logo.svg"
                  alt="Seedext"
                  width={166}
                  height={25}
                  className="h-auto w-28 sm:w-37"
                />
              </Link>
              <nav
                aria-label="Main"
                className="flex h-full gap-4 text-sm font-medium sm:gap-8"
              >
                <Link
                  to="/"
                  activeOptions={{ exact: true }}
                  className="flex items-center gap-2 border-b-2 border-transparent text-white/75 hover:text-white aria-[current=page]:border-sky-blue aria-[current=page]:text-ice"
                >
                  <CalendarDays className="hidden size-4 sm:block" /> Meetings
                </Link>
                <Link
                  to="/health"
                  className="flex items-center gap-2 border-b-2 border-transparent text-white/75 hover:text-white aria-[current=page]:border-sky-blue aria-[current=page]:text-ice"
                >
                  <Activity className="hidden size-4 sm:block" />{' '}
                  <span className="hidden sm:inline">System status</span>
                  <span className="sm:hidden">Status</span>
                </Link>
              </nav>
            </div>
          </header>
          {children}
        </QueryClientProvider>
        <Scripts />
      </body>
    </html>
  );
}
