import {
  useMutation,
  useQueryClient,
  type UseQueryResult,
} from '@tanstack/react-query';
import { LoaderCircle, RefreshCw } from 'lucide-react';
import { ItemList, type Item } from '@/components/items';
import { Button } from '@/components/ui';
import { WorkspaceHelper } from '@/helpers';
import type { Extraction } from './extraction.type';

export function ExtractionResults({
  meetingPath,
  query,
  type,
  ownerName,
  owner,
  onEvidence,
}: {
  meetingPath: string;
  query: UseQueryResult<Extraction>;
  type: Item['type'];
  ownerName: string;
  owner: boolean;
  onEvidence: (position: number) => void;
}) {
  const client = useQueryClient();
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
  if (run.status === 'failed')
    return (
      <div role="alert" className="space-y-3 p-8 text-center text-sm">
        <p>Analysis failed. The transcript is still available.</p>
        {owner ? (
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
      {run.simulated && (
        <p className="text-right text-xs text-muted-foreground">
          Simulated extraction
        </p>
      )}
      {items.length ? (
        <ItemList
          items={items}
          onEvidence={onEvidence}
          transcriptPath={meetingPath + '/transcript'}
          ownerName={ownerName}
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
    </div>
  );
}
