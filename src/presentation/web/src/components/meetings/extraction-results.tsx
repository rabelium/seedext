import {
  useMutation,
  useQueryClient,
  type UseQueryResult,
} from '@tanstack/react-query';
import { LoaderCircle, RefreshCw } from 'lucide-react';
import {
  RelationshipPanel,
  type Destination,
} from '@/components/relationships';
import { ItemList, type Item } from '@/components/items';
import { IconButton } from '@/components/ui';
import { WorkspaceHelper } from '@/helpers';
import type { Extraction } from './extraction.type';
import type { MeetingSummary } from './meeting-summary.type';

export function ExtractionResults({
  meeting,
  meetingsPath,
  open,
  query,
  type,
  initialItemId,
}: {
  meeting: MeetingSummary;
  meetingsPath: string;
  open: (target: Destination, originItem?: string) => void;
  query: UseQueryResult<Extraction>;
  type: Item['type'];
  initialItemId?: string;
}) {
  const client = useQueryClient();
  const meetingPath = WorkspaceHelper.meetingPath(meetingsPath, meeting.id);
  const retry = useMutation({
    mutationFn: async () => {
      const response = await WorkspaceHelper.write(
        meetingPath + '/extraction/retry',
        'POST',
      );
      if (!response.ok) throw new Error('Unable to retry');
    },
    onSettled: async () => {
      await Promise.all([
        query.refetch(),
        client.invalidateQueries({ queryKey: ['meetings'] }),
      ]);
    },
    retry: false,
  });
  const run = query.data;

  if (query.isError)
    return (
      <div role="alert" className="space-y-3 p-8 text-center text-sm">
        <p>These results are unavailable.</p>
        <IconButton
          title="Reload analysis"
          icon={RefreshCw}
          onClick={() => void query.refetch()}
        />
      </div>
    );
  if (!run || run.status === 'queued' || run.status === 'processing')
    return (
      <div role="status" className="space-y-2 p-10 text-center text-sm">
        <LoaderCircle className="mx-auto mb-4 size-6 text-secondary-foreground motion-safe:animate-spin" />
        <p className="font-medium">
          {!run
            ? 'Loading results…'
            : run.status === 'queued'
              ? 'Waiting for analysis…'
              : 'Finding actions and decisions…'}
        </p>
        <p className="text-muted-foreground">
          You can read the transcript or open another meeting while you wait.
        </p>
      </div>
    );
  if (run.status === 'unconfigured')
    return (
      <div role="status" className="space-y-2 p-8 text-center text-sm">
        <p className="font-medium">AI analysis is paused</p>
        <p className="text-muted-foreground">
          You can read the transcript now. Analysis will start once an
          extraction provider is configured.
        </p>
      </div>
    );
  if (run.status === 'failed')
    return (
      <div role="alert" className="space-y-3 p-8 text-center text-sm">
        <p>Analysis failed. The transcript is still available.</p>
        {meeting.access === 'owner' ? (
          <IconButton
            title="Retry analysis"
            icon={RefreshCw}
            disabled={retry.isPending}
            onClick={() => retry.mutate()}
          />
        ) : (
          <p className="text-muted-foreground">The meeting owner can retry.</p>
        )}
        {retry.isError && (
          <p className="text-error-foreground">
            Could not retry. Please try again.
          </p>
        )}
      </div>
    );

  const items = run.items.filter((item) => item.type === type);
  return (
    <div className="space-y-3 px-4 py-4 sm:px-8 sm:py-5">
      {(run.relationshipStatus === 'queued' ||
        run.relationshipStatus === 'processing') && (
        <p
          role="status"
          className="flex items-center gap-2 text-sm text-muted-foreground"
        >
          <LoaderCircle
            aria-hidden="true"
            className="size-4 motion-safe:animate-spin"
          />
          Finding related actions and decisions…
        </p>
      )}
      {run.relationshipStatus === 'failed' && (
        <div
          role="alert"
          className="flex items-center gap-2 text-sm text-muted-foreground"
        >
          {retry.isError
            ? 'Could not retry relationship analysis.'
            : 'Relationship analysis failed.'}
          {meeting.access === 'owner' && (
            <IconButton
              title="Retry relationship analysis"
              icon={RefreshCw}
              disabled={retry.isPending}
              onClick={() => retry.mutate()}
            />
          )}
        </div>
      )}
      {run.profile && (
        <section
          aria-label="Meeting overview"
          className="space-y-2 pb-1 text-sm"
        >
          <p className="text-xs font-medium text-muted-foreground">
            AI overview
          </p>
          <p className="leading-relaxed wrap-anywhere">
            {run.profile.overview}
          </p>
          {run.profile.topics.length > 0 && (
            <ul aria-label="Topics" className="flex flex-wrap gap-1.5">
              {[...new Set(run.profile.topics)].map((topic) => (
                <li
                  key={topic}
                  className="rounded-md bg-secondary px-2 py-1 text-xs text-secondary-foreground wrap-anywhere"
                >
                  {topic}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      <RelationshipPanel
        meetingId={meeting.id}
        meetingsPath={meetingsPath}
        actions={type === 'action'}
        open={open}
        initialItemId={initialItemId}
      >
        {items.length ? (
          <ItemList
            items={items}
            onEvidence={(turn, itemId) =>
              open({ id: meeting.id, view: 'transcript', turn }, itemId)
            }
            transcriptPath={meetingPath + '/transcript'}
            ownerName={meeting.ownerName}
          />
        ) : (
          <p
            role="status"
            className="py-12 text-center text-sm text-muted-foreground"
          >
            No {type === 'action' ? 'actions' : 'decisions'} found in this
            meeting.
          </p>
        )}
      </RelationshipPanel>
    </div>
  );
}
