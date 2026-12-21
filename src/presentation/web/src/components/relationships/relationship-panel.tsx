import { useLayoutEffect, type ReactNode } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { WorkspaceHelper } from '@/helpers';
import type { Destination } from './destination.type';
import type { Relationship } from './relationship.type';
import { RelationshipContext } from './relationship-context';
import { RelatedMeetings } from './related-meetings';
import { RelationshipList } from './relationship-list';

export function RelationshipPanel({
  meetingId,
  meetingsPath,
  open,
  actions,
  initialItemId,
  children,
}: {
  meetingId: string;
  meetingsPath: string;
  open: (target: Destination, originItem?: string) => void;
  actions: boolean;
  initialItemId?: string;
  children: ReactNode;
}) {
  const client = useQueryClient();
  const path =
    WorkspaceHelper.meetingPath(meetingsPath, meetingId) + '/relationships';
  const links = useQuery({
    queryKey: ['relationships', path],
    queryFn: ({ signal }) => WorkspaceHelper.get<Relationship[]>(path, signal),
    // Other meetings can finish extraction or lose access while this panel is open.
    refetchInterval: 10000,
    gcTime: 0,
    retry: false,
  });
  // Timelines change the height of preceding cards. Position once after the
  // first lookup settles, without moving the reader on subsequent refreshes.
  useLayoutEffect(() => {
    if (!initialItemId || links.isPending) return;
    const target = document.getElementById('meeting-item-' + initialItemId);
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: 'start' });
  }, [initialItemId, links.isPending]);

  const change = useMutation({
    mutationFn: async ({
      link,
      accept,
    }: {
      link: Relationship;
      accept: boolean;
    }) => {
      const url =
        WorkspaceHelper.meetingPath(meetingsPath, link.source.meetingId) +
        '/relationships/' +
        encodeURIComponent(link.id);
      const response = await WorkspaceHelper.write(
        url,
        accept ? 'PUT' : 'DELETE',
      );
      if (!response.ok) throw new Error('Review unavailable');
    },
    onSettled: () => WorkspaceHelper.refreshItems(client),
    retry: false,
  });
  return (
    <RelationshipContext.Provider
      value={{
        links: links.isError ? [] : (links.data ?? []),
        meetingId,
        path,
        open,
        review: (link, accept) => change.mutate({ link, accept }),
        busy: change.isPending,
      }}
    >
      {links.isError && (
        <p role="alert" className="text-sm text-muted-foreground">
          Related items are unavailable.
        </p>
      )}
      {change.isError && (
        <p role="alert" className="text-sm text-error-foreground">
          Could not save this review. Check your access and the latest item
          status.
        </p>
      )}
      <RelatedMeetings />
      {actions && <RelationshipList />}
      {children}
    </RelationshipContext.Provider>
  );
}
