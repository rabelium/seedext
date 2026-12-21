import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { Building2, CircleAlert, LoaderCircle, UserRound } from 'lucide-react';
import { Button, IdentitySelect, type IdentityOption } from '@/components/ui';
import { WorkspaceHelper } from '@/helpers';
import { ItemContext, SharedItems } from '@/components/items';
import { MeetingList, type MeetingSummary } from '@/components/meetings';

export const Route = createFileRoute('/')({ component: MeetingsPage });

function MeetingsPage() {
  const [selectedOrganization, setOrganization] = useState('');
  const [selectedUser, setUser] = useState('');
  const organizations = useQuery({
    queryKey: ['organizations'],
    queryFn: ({ signal }) => WorkspaceHelper.get<IdentityOption[]>('', signal),
    retry: 1,
  });
  const organization =
    organizations.data?.find((option) => option.id === selectedOrganization) ??
    organizations.data?.[0];
  const organizationId = organization?.id ?? '';
  const usersPath = '/' + encodeURIComponent(organizationId) + '/users';
  const users = useQuery({
    queryKey: ['users', organizationId],
    queryFn: ({ signal }) =>
      WorkspaceHelper.get<IdentityOption[]>(usersPath, signal),
    enabled: !!organizationId,
    retry: 1,
  });
  const user =
    users.data?.find((option) => option.id === selectedUser) ?? users.data?.[0];
  const userId = user?.id ?? '';
  const meetingsPath =
    usersPath + '/' + encodeURIComponent(userId) + '/meetings';
  const meetings = useQuery({
    queryKey: ['meetings', organizationId, userId],
    queryFn: ({ signal }) =>
      WorkspaceHelper.get<MeetingSummary[]>(meetingsPath, signal),
    enabled: !!organizationId && !!userId,
    refetchInterval: ({ state }) =>
      state.data?.some((meeting) => meeting.isExtracting) ? 2500 : false,
    gcTime: 0,
    retry: 1,
  });
  const failed = [organizations, users, meetings].find(
    (query) => query.isError,
  );
  const emptyDirectory =
    organizations.data?.length === 0 || users.data?.length === 0;

  return (
    <main className="mx-auto max-w-6xl px-5 py-7 sm:px-10 sm:py-11">
      <section
        aria-label="Viewing as"
        className="relative isolate overflow-hidden rounded-2xl border border-primary/15 bg-linear-to-r from-banner via-banner to-banner-end p-5 text-banner-foreground sm:p-8 dark:border-sky-blue/20"
      >
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 -z-10 hidden h-full w-[45%] text-wave opacity-45 sm:block"
          viewBox="0 0 460 156"
          fill="none"
          preserveAspectRatio="none"
        >
          {Array.from({ length: 32 }, (_, i) => (
            <path
              key={i}
              d={`M0 ${222 - i * 1.7} C150 ${128 - i * 6} 205 ${-72 + i * 7} 310 ${42 + i * 2} S446 ${126 - i * 5} 501 ${21 - i * 3}`}
              stroke="currentColor"
              strokeWidth="0.85"
            />
          ))}
        </svg>
        <div className="grid max-w-[670px] gap-4 sm:grid-cols-[1.14fr_1fr] sm:gap-6">
          <IdentitySelect
            label="Organization"
            icon={<Building2 className="size-5" />}
            options={organizations.data}
            value={organizationId}
            onChange={(id) => {
              setOrganization(id);
              setUser('');
            }}
          />
          <IdentitySelect
            label="User"
            icon={
              user ? (
                <span className="grid size-6 place-items-center rounded-full bg-primary text-[11px] font-semibold text-white">
                  {user.name
                    .split(' ')
                    .map((part) => part[0])
                    .slice(0, 2)
                    .join('')}
                </span>
              ) : (
                <UserRound className="size-5" />
              )
            }
            options={organizationId ? users.data : []}
            value={userId}
            onChange={setUser}
          />
        </div>
      </section>
      <ItemContext.Provider
        key={meetingsPath}
        value={{
          path: usersPath + '/' + encodeURIComponent(userId) + '/items',
          userId,
          members: users.data ?? [],
        }}
      >
        <SharedItems />
        <h1 className="mt-9 mb-5 flex items-center gap-3 text-3xl font-semibold tracking-[-0.045em] sm:text-[2rem]">
          Meetings
          {meetings.data && !failed && (
            <span
              aria-live="polite"
              className="rounded-lg bg-secondary px-2.5 py-1 text-sm font-semibold tracking-normal text-secondary-foreground tabular-nums"
            >
              {meetings.data.length}
            </span>
          )}
        </h1>
        <div className="overflow-hidden rounded-2xl border bg-card text-card-foreground shadow-xs">
          {failed ? (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-center gap-3 p-10 text-sm"
            >
              <CircleAlert className="size-5 text-error-foreground" /> Couldn’t
              load the workspace.
              <Button
                variant="outline"
                size="sm"
                onClick={() => void failed.refetch()}
              >
                Try again
              </Button>
            </div>
          ) : emptyDirectory ? (
            <p className="p-12 text-center text-muted-foreground">
              No users available.
            </p>
          ) : !organization || !meetings.data ? (
            <p className="flex items-center justify-center gap-2 p-12 text-sm text-muted-foreground">
              <LoaderCircle className="size-4 motion-safe:animate-spin" />{' '}
              Loading meetings…
            </p>
          ) : meetings.data.length ? (
            <MeetingList meetings={meetings.data} meetingsPath={meetingsPath} />
          ) : (
            <p className="p-12 text-center text-muted-foreground">
              No meetings are available to this user.
            </p>
          )}
        </div>
      </ItemContext.Provider>
    </main>
  );
}
