import { useId, useState } from 'react';
import { Check, Pencil, X } from 'lucide-react';
import { Button, IconButton } from '@/components/ui';
import { ItemDraftHelper } from '@/helpers';
import { ItemAssignees } from './item-assignees';
import { ItemDialog } from './item-dialog';
import { ItemSources } from './item-sources';
import type { Item } from './item.type';
import type { ItemFields } from './item-fields.type';

const input =
  'w-full rounded-lg border border-input bg-background px-3 py-2.5 font-normal text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/40';
const reviews = {
  pending: 'Needs review',
  confirmed: 'Confirmed',
  dismissed: 'Dismissed',
} as const;

export function ItemEditor({
  item,
  transcriptPath,
  busy,
  error,
  onClose,
  onSave,
}: {
  item: Item;
  transcriptPath?: string;
  busy: boolean;
  error?: string;
  onClose: () => void;
  onSave: (fields: Partial<ItemFields>, version: number) => void;
}) {
  const formId = useId();
  const [base, setBase] = useState(item);
  const [draft, setDraft] = useState(() => ItemDraftHelper.fields(item));
  const [pending, setPending] = useState('');
  const fields = ItemDraftHelper.fields(draft);
  const changes = ItemDraftHelper.changes(base, fields);
  const changed = Object.keys(changes).length > 0;
  const outdated = base.version !== item.version;
  const action = item.type === 'action';
  const deadline = ItemDraftHelper.deadline(draft.timing);
  const missing =
    action && draft.review === 'confirmed' && !draft.assignees.length;
  const invalid = missing || !fields.summary || !!pending.trim();
  const canSave = changed && !invalid && !busy && !outdated;
  return (
    <ItemDialog
      title={'Edit ' + item.type}
      icon={Pencil}
      busy={busy}
      cancelLabel={outdated ? null : 'Cancel'}
      dirty={changed || !!pending.trim()}
      onClose={onClose}
      error={outdated ? undefined : error}
      footer={
        outdated ? (
          <>
            <p role="alert" className="w-full font-medium">
              Someone saved changes while you were editing.
            </p>
            <div className="max-h-24 w-full overflow-auto text-xs wrap-anywhere">
              {Object.entries(ItemDraftHelper.changes(base, item)).map(
                ([key, value]) => (
                  <p key={key}>
                    <strong>
                      {ItemDraftHelper.label(
                        item.type,
                        key as keyof ItemFields,
                      )}
                    </strong>{' '}
                    ·{' '}
                    {ItemDraftHelper.display(
                      item.type,
                      key as keyof ItemFields,
                      value,
                    )}
                  </p>
                ),
              )}
            </div>
            <Button
              variant="outline"
              onClick={() => {
                setBase(item);
                setDraft(ItemDraftHelper.fields(item));
                setPending('');
              }}
            >
              Use saved version
            </Button>
            <Button
              onClick={() => {
                setBase(item);
                setDraft({ ...ItemDraftHelper.fields(item), ...changes });
              }}
            >
              Keep my edits
            </Button>
          </>
        ) : (
          <Button form={formId} type="submit" disabled={!canSave}>
            <Check />
            {busy ? 'Saving…' : 'Save changes'}
          </Button>
        )
      }
    >
      <form
        id={formId}
        onSubmit={(event) => {
          event.preventDefault();
          if (canSave) onSave(changes, base.version);
        }}
      >
        <fieldset disabled={busy} className="min-w-0 space-y-5">
          {item.reviewReason && (
            <p className="rounded-lg bg-amber-500/10 px-3 py-2 text-amber-900 dark:text-amber-200">
              {item.reviewReason}
            </p>
          )}
          <label className="grid gap-2 font-medium">
            Summary
            <textarea
              className={input}
              value={draft.summary}
              required
              rows={3}
              maxLength={2000}
              onChange={(event) =>
                setDraft({ ...draft, summary: event.target.value })
              }
            />
            {!fields.summary && (
              <span role="alert" className="text-xs text-error-foreground">
                Enter a summary.
              </span>
            )}
          </label>
          {transcriptPath && item.evidence && (
            <ItemSources path={transcriptPath} positions={item.evidence} />
          )}
          {action && (
            <ItemAssignees
              names={draft.assignees}
              pending={pending}
              onPending={setPending}
              onChange={(assignees) => setDraft({ ...draft, assignees })}
            />
          )}
          {action ? (
            <div className="grid gap-2">
              <label className="font-medium" htmlFor={formId + '-deadline'}>
                Deadline
              </label>
              <div className="flex items-center gap-2">
                <input
                  id={formId + '-deadline'}
                  type="datetime-local"
                  max="9999-12-31T23:59"
                  className={input + ' min-w-0'}
                  value={deadline}
                  aria-describedby={
                    draft.timing && !deadline ? formId + '-timing' : undefined
                  }
                  onChange={(event) =>
                    setDraft({ ...draft, timing: event.target.value || null })
                  }
                />
                {draft.timing && (
                  <IconButton
                    icon={X}
                    title="Clear deadline"
                    onClick={() => setDraft({ ...draft, timing: null })}
                  />
                )}
              </div>
              {draft.timing && !deadline && (
                <p
                  id={formId + '-timing'}
                  className="text-xs wrap-anywhere text-muted-foreground"
                >
                  Current timing · {draft.timing}
                </p>
              )}
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="grid gap-2 font-medium">
                Effective date or timing
                <input
                  className={input}
                  placeholder="No date specified"
                  value={draft.timing ?? ''}
                  maxLength={500}
                  onChange={(event) =>
                    setDraft({ ...draft, timing: event.target.value })
                  }
                />
              </label>
              <label className="grid gap-2 font-medium">
                Condition
                <input
                  className={input}
                  placeholder="No condition"
                  value={draft.condition ?? ''}
                  maxLength={1000}
                  onChange={(event) =>
                    setDraft({ ...draft, condition: event.target.value })
                  }
                />
              </label>
            </div>
          )}
          {item.canReview && (
            <fieldset>
              <legend className="mb-2 font-medium">Review status</legend>
              <div className="grid grid-cols-3 gap-1 rounded-xl bg-muted p-1">
                {(Object.keys(reviews) as Item['review'][]).map((value) => (
                  <label
                    key={value}
                    className="flex min-h-9 cursor-pointer items-center justify-center rounded-lg px-1 text-center text-xs font-medium text-muted-foreground has-checked:bg-card has-checked:text-foreground has-checked:shadow-sm has-focus-visible:ring-2 has-focus-visible:ring-ring sm:text-sm"
                  >
                    <input
                      type="radio"
                      name="review"
                      className="sr-only"
                      checked={draft.review === value}
                      onChange={() => setDraft({ ...draft, review: value })}
                    />
                    {reviews[value]}
                  </label>
                ))}
              </div>
            </fieldset>
          )}
          {missing && (
            <p role="alert" className="text-error-foreground">
              Add an assignee{item.canReview ? ' or select Needs review' : ''}{' '}
              before saving this action.
            </p>
          )}
        </fieldset>
      </form>
    </ItemDialog>
  );
}
