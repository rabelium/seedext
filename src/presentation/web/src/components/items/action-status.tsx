import { useContext, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Ban,
  Check,
  CircleCheck,
  CircleDashed,
  Clock3,
  RotateCcw,
  TriangleAlert,
} from 'lucide-react';
import { RelationshipAnalysis } from '@/components/relationships';
import { Button, IconButton } from '@/components/ui';
import { WorkspaceHelper } from '@/helpers';
import type { ActionWork } from './action-work.type';
import type { Item } from './item.type';
import { ItemContext } from './item-context';
import { ItemDialog } from './item-dialog';

export function ActionStatus({ item, work }: { item: Item; work: ActionWork }) {
  const { path } = useContext(ItemContext);
  const cache = useQueryClient();
  const [dialog, setDialog] = useState<{
    status: 'completed' | 'cancelled';
    version: number;
    override: { id: string; version: number }[];
  }>();
  const mutation = useMutation({
    mutationFn: async (change: {
      status: ActionWork['status'];
      version: number;
      override?: { id: string; version: number }[];
    }) => {
      const response = await WorkspaceHelper.write(
        path + '/' + encodeURIComponent(item.id) + '/status',
        'PATCH',
        change,
      );
      if (response.status === 409)
        throw new Error(
          'The action or its prerequisites changed. Review the latest details and try again.',
        );
      if (response.status === 404)
        throw new Error('You no longer have permission to change this action.');
      if (!response.ok)
        throw new Error('Could not update this action. Please try again.');
    },
    onSettled: async () => {
      setDialog(undefined);
      await WorkspaceHelper.refreshItems(cache);
    },
    retry: false,
  });
  const busy = mutation.isPending;
  const waiting = work.blockers.length > 0;
  const cancelled = work.status === 'cancelled';
  const open = work.status === 'open';
  const cancelling = dialog?.status === 'cancelled';
  const stale =
    dialog &&
    (dialog.version !== item.version ||
      (cancelling
        ? !work.canCancel
        : !work.canComplete ||
          dialog.override.length !== work.blockers.length ||
          dialog.override.some(
            ({ id, version }, index) =>
              work.blockers[index]?.id !== id ||
              work.blockers[index]?.version !== version,
          )));
  const StatusIcon = waiting
    ? Clock3
    : open
      ? CircleDashed
      : cancelled
        ? Ban
        : CircleCheck;
  const change = (status: ActionWork['status']) => {
    mutation.reset();
    if (status === 'cancelled' || (status === 'completed' && waiting)) {
      setDialog({
        status,
        version: item.version,
        override:
          status === 'completed'
            ? work.blockers.map(({ id, version }) => ({ id, version }))
            : [],
      });
    } else {
      mutation.mutate({ status, version: item.version });
    }
  };

  return (
    <div className="space-y-1 text-sm">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span
          className={
            waiting
              ? 'text-amber-800 dark:text-amber-200'
              : open
                ? 'text-secondary-foreground'
                : cancelled
                  ? 'text-muted-foreground'
                  : 'text-success-foreground'
          }
        >
          <StatusIcon aria-hidden="true" className="mr-1.5 inline size-4" />
          <span role="status" className="font-medium">
            {waiting
              ? 'Open · Waiting'
              : open
                ? 'Open'
                : cancelled
                  ? 'Cancelled'
                  : 'Completed'}
          </span>
        </span>
        {!open && work.changedAt && (
          <time
            className="text-xs text-muted-foreground"
            dateTime={work.changedAt}
          >
            {new Date(work.changedAt).toLocaleString()}
          </time>
        )}
        <div className="ml-auto flex gap-1">
          {open && work.canComplete && (
            <IconButton
              title="Complete action"
              icon={Check}
              size="icon-sm"
              variant="outline"
              aria-haspopup={waiting ? 'dialog' : undefined}
              disabled={busy}
              onClick={() => change('completed')}
            />
          )}
          {open && work.canCancel && (
            <IconButton
              title="Cancel action"
              icon={Ban}
              size="icon-sm"
              variant="outline"
              aria-haspopup="dialog"
              disabled={busy}
              onClick={() => change('cancelled')}
            />
          )}
          {!open && (cancelled ? work.canCancel : work.canComplete) && (
            <IconButton
              title={cancelled ? 'Restore action' : 'Reopen action'}
              icon={RotateCcw}
              size="icon-sm"
              variant="outline"
              disabled={busy}
              onClick={() => change('open')}
            />
          )}
        </div>
      </div>
      {open && work.proposal && (
        <p className="rounded-lg bg-secondary px-3 py-2 text-xs leading-relaxed text-secondary-foreground">
          <strong>
            {work.proposal.status === 'completed'
              ? 'Reported complete'
              : 'Cancellation reported'}{' '}
            · Awaiting confirmation
          </strong>
          <span className="mt-0.5 block">{work.proposal.summary}</span>
        </p>
      )}
      {mutation.isError && (
        <p role="alert" className="text-error-foreground">
          {mutation.error instanceof TypeError
            ? 'Connection lost. Check the latest status before retrying.'
            : mutation.error.message}
        </p>
      )}
      {dialog && (
        <ItemDialog
          title={
            stale
              ? 'Action changed'
              : cancelling
                ? 'Cancel this action?'
                : 'Open prerequisites'
          }
          icon={cancelling ? Ban : TriangleAlert}
          busy={busy}
          onClose={() => setDialog(undefined)}
          cancelLabel="Go back"
          footer={
            !stale && (
              <Button
                variant={cancelling ? 'destructive' : 'default'}
                disabled={busy}
                onClick={() => mutation.mutate(dialog)}
              >
                {cancelling ? 'Cancel action' : 'Complete anyway'}
              </Button>
            )
          }
        >
          {stale ? (
            <p role="alert">
              Review the latest action and its prerequisites before trying
              again.
            </p>
          ) : (
            <div className="space-y-3">
              <p className="font-medium wrap-anywhere">{item.summary}</p>
              {cancelling ? (
                <>
                  <p>
                    This cancels the action for everyone. You can restore it
                    later.
                  </p>
                  <RelationshipAnalysis
                    itemId={item.id}
                    type="action"
                    preview
                  />
                </>
              ) : (
                <>
                  <p>
                    These prerequisites are still open. Completing this action
                    will leave them open.
                  </p>
                  <ul className="list-disc space-y-2 rounded-lg bg-muted py-3 pr-4 pl-8">
                    {work.blockers.map((blocker) => (
                      <li key={blocker.id} className="wrap-anywhere">
                        {blocker.summary}
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          )}
        </ItemDialog>
      )}
    </div>
  );
}
