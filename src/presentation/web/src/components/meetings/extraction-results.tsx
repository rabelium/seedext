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
import { Button } from '@/components/ui';
import { WorkspaceHelper } from '@/helpers';
import type { Extraction } from './extraction.type';
import type { MeetingSummary } from './meeting-summary.type';

export function ExtractionResults({
  meeting,
  meetingsPath,
  open,
  query,
  type,
  onEvidence,
}: {
  meeting: MeetingSummary;
  meetingsPath: string;
  open: (target: Destination, originItem?: string) => void;
  query: UseQueryResult<Extraction>;
  type: Item['type'];
  onEvidence: (position: number) => void;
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
        <Button variant="outline" onClick={() => void query.refetch()}>
          Try again
        </Button>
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
          <Button
            variant="outline"
            disabled={retry.isPending}
            onClick={() => retry.mutate()}
          >
            <RefreshCw />
            Retry analysis
          </Button>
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
      <RelationshipPanel
        meetingId={meeting.id}
        meetingsPath={meetingsPath}
        actions={type === 'action'}
        open={open}
      >
        {items.length ? (
          <ItemList
            items={items}
            onEvidence={onEvidence}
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
