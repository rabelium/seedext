import { useContext, useId, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  AudioLines,
  CalendarClock,
  CircleCheck,
  History,
  ListChecks,
  Network,
  Pencil,
  Share2,
  Users,
} from 'lucide-react';
import { cn, ItemDraftHelper, WorkspaceHelper } from '@/helpers';
import { Button, IconButton, type IdentityOption } from '@/components/ui';
import {
  RelationshipAnalysis,
  RelationshipList,
} from '@/components/relationships';
import { ActionStatus } from './action-status';
import { ItemContext } from './item-context';
import { ItemDialog } from './item-dialog';
import { ItemEditor } from './item-editor';
import { ItemHistory } from './item-history';
import { ItemSharing } from './item-sharing';
import type { Item } from './item.type';
import type { ItemFields } from './item-fields.type';

export function ItemCard({
  item,
  onEvidence,
  transcriptPath,
  ownerName,
}: {
  item: Item;
  onEvidence?: (position: number, itemId: string) => void;
  transcriptPath?: string;
  ownerName?: string;
}) {
  const { path } = useContext(ItemContext);
  const title = useId();
  const cache = useQueryClient();
  const [mode, setMode] = useState<'edit' | 'share' | 'history' | 'analysis'>();
  const mutation = useMutation({
    mutationFn: async (
      change:
        | { fields: Partial<ItemFields>; version: number }
        | { person: IdentityOption; grant: boolean },
    ) => {
      const url = path + '/' + encodeURIComponent(item.id);
      const response =
        'fields' in change
          ? await WorkspaceHelper.write(url, 'PATCH', {
              version: change.version,
              ...change.fields,
            })
          : await WorkspaceHelper.write(
              url + '/shares/' + encodeURIComponent(change.person.id),
              change.grant ? 'PUT' : 'DELETE',
            );
      if (response.status === 409)
        throw new Error(
          'This version is out of date. Try again to load the latest changes.',
        );
      if (response.status === 404)
        throw new Error('Your access has changed. This update was not saved.');
      if (!response.ok)
        throw new Error(
          'fields' in change
            ? 'Check the summary and assignees and try again.'
            : 'Unable to change access. Make sure the recipient is not the meeting owner.',
        );
      return 'fields' in change
        ? 'Changes saved'
        : change.grant
          ? 'Shared with ' + change.person.name
          : 'Removed access for ' + change.person.name;
    },
    onSuccess: (_message, change) => {
      if ('fields' in change) setMode(undefined);
    },
    onSettled: async (_message, error) => {
      if (error instanceof TypeError) return;
      await WorkspaceHelper.refreshItems(cache);
    },
    retry: false,
  });
  const action = item.type === 'action';
  const canAnalyze =
    !!onEvidence &&
    item.review === 'confirmed' &&
    (!action || item.work?.status === 'open');
  const analysisTitle = action ? 'Dependencies and impact' : 'Decision lineage';
  const Icon = action ? ListChecks : CircleCheck;
  const editLabel = 'Edit ' + item.type;
  const shareLabel =
    'Share ' +
    item.type +
    (item.recipients?.length ? ' (' + item.recipients.length + ')' : '');
  const busy = mutation.isPending;
  const error =
    mutation.error instanceof TypeError
      ? 'Connection lost. Check your connection and try again.'
      : mutation.error?.message;
  const open = (view: typeof mode) => {
    mutation.reset();
    setMode(view);
  };
  return (
    <article
      id={onEvidence ? 'meeting-item-' + item.id : undefined}
      tabIndex={onEvidence ? -1 : undefined}
      aria-labelledby={title}
      className={cn(
        'relative scroll-mt-24 space-y-3 px-4 py-5 outline-hidden motion-safe:transition-colors sm:px-5',
        'focus:before:absolute focus:before:inset-y-4 focus:before:left-0 focus:before:w-1 focus:before:rounded-r-full',
        action
          ? 'focus:bg-primary/5 focus:before:bg-primary dark:focus:bg-secondary-foreground/10 dark:focus:before:bg-secondary-foreground'
          : 'focus:bg-success/5 focus:before:bg-success-foreground dark:focus:bg-success/10',
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
          <span
            className={
              action ? 'text-secondary-foreground' : 'text-success-foreground'
            }
          >
            <Icon className="mr-1 inline size-4" />
            {action ? 'Action' : 'Decision'}
          </span>
          {item.review === 'pending' && (
            <span className="rounded-md bg-amber-500/15 px-2 py-1 text-amber-800 dark:text-amber-200">
              Needs review
            </span>
          )}
          {item.review === 'dismissed' && (
            <span className="rounded-md bg-muted px-2 py-1 text-muted-foreground">
              Dismissed
            </span>
          )}
          {item.version > 1 && (
            <span className="font-normal text-muted-foreground">Updated</span>
          )}
        </div>
        <div className="flex items-center gap-1">
          {canAnalyze && (
            <IconButton
              title={analysisTitle}
              icon={Network}
              size="icon-sm"
              aria-haspopup="dialog"
              onClick={() => open('analysis')}
            />
          )}
          {!!item.history?.length && (
            <IconButton
              icon={History}
              size="icon-sm"
              title="Item history"
              aria-expanded={mode === 'history'}
              onClick={() => open(mode === 'history' ? undefined : 'history')}
            />
          )}
          {item.canEdit && (
            <IconButton
              icon={Pencil}
              size="icon-sm"
              title={editLabel}
              aria-haspopup="dialog"
              onClick={() => open('edit')}
            />
          )}
          {item.canShare && (
            <IconButton
              icon={Share2}
              size="icon-sm"
              title={shareLabel}
              aria-haspopup="dialog"
              onClick={() => open('share')}
            />
          )}
        </div>
      </div>
      <h3 id={title} className="leading-snug font-medium wrap-anywhere">
        {item.summary}
      </h3>
      {action && item.work && item.review === 'confirmed' && (
        <ActionStatus item={item} work={item.work} />
      )}
      <dl className="grid gap-1.5 text-sm wrap-anywhere text-muted-foreground empty:hidden">
        {!!item.assignees?.length && (
          <div className="flex gap-2">
            <dt>
              <Users className="mt-0.5 size-4" />
              <span className="sr-only">Assignees</span>
            </dt>
            <dd>{item.assignees.join(', ')}</dd>
          </div>
        )}
        {action && item.deadline && (
          <div className="flex gap-2">
            <dt className="flex items-center gap-2">
              <CalendarClock className="size-4" aria-hidden="true" />
              Deadline
            </dt>
            <dd>
              <time dateTime={item.deadline}>
                {ItemDraftHelper.display('deadline', item.deadline)}
              </time>
            </dd>
          </div>
        )}
      </dl>
      {item.reviewReason && (
        <p className="text-sm text-muted-foreground">{item.reviewReason}</p>
      )}
      {item.evidence && onEvidence && (
        <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
          <AudioLines className="size-4" />
          Source
          {item.evidence.map((position) => (
            <Button
              key={position}
              variant="secondary"
              size="xs"
              title={'View transcript turn ' + position}
              onClick={() => onEvidence(position, item.id)}
            >
              #{position}
            </Button>
          ))}
        </div>
      )}
      {onEvidence && action && item.evidence?.length ? (
        <RelationshipList itemId={item.id} originalTurn={item.evidence[0]} />
      ) : null}
      {onEvidence && <RelationshipList itemId={item.id} />}
      {mode === 'analysis' && canAnalyze && (
        <ItemDialog
          icon={Network}
          title={analysisTitle}
          busy={false}
          onClose={() => open(undefined)}
          cancelLabel={null}
          footer={null}
        >
          <p className="mb-4 border-l-2 border-primary pl-3 font-medium wrap-anywhere">
            {item.summary}
          </p>
          <RelationshipAnalysis
            itemId={item.id}
            type={item.type}
            onNavigate={() => open(undefined)}
          />
        </ItemDialog>
      )}
      {mode === 'history' && <ItemHistory item={item} />}
      {mode === 'edit' && item.canEdit && (
        <ItemEditor
          item={item}
          transcriptPath={transcriptPath}
          busy={busy}
          error={
            mutation.variables &&
            'fields' in mutation.variables &&
            mutation.variables.version === item.version
              ? error
              : undefined
          }
          onClose={() => open(undefined)}
          onSave={(fields, version) => mutation.mutate({ fields, version })}
        />
      )}
      {mode === 'share' && item.canShare && (
        <ItemSharing
          item={item}
          ownerName={ownerName}
          busy={busy}
          error={error}
          message={mutation.data}
          onClose={() => open(undefined)}
          onChange={async (person, grant) => {
            try {
              await mutation.mutateAsync({ person, grant });
              return true;
            } catch {
              return false;
            }
          }}
        />
      )}
      {!mode && mutation.isSuccess && (
        <p
          role="status"
          className="text-sm font-medium text-success-foreground"
        >
          {mutation.data}
        </p>
      )}
    </article>
  );
}
