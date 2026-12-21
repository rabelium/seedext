import { useContext, useState } from 'react';
import { Check, LockKeyhole, Share2, UserMinus, UserPlus } from 'lucide-react';
import { Button, IconButton, type IdentityOption } from '@/components/ui';
import { ItemContext } from './item-context';
import { ItemDialog } from './item-dialog';
import type { Item } from './item.type';

export function ItemSharing({
  item,
  ownerName,
  busy,
  error,
  message,
  onChange,
  onClose,
}: {
  item: Item;
  ownerName?: string;
  busy: boolean;
  error?: string;
  message?: string;
  onChange: (person: IdentityOption, grant: boolean) => Promise<boolean>;
  onClose: () => void;
}) {
  const { members, userId } = useContext(ItemContext);
  const [selectedId, select] = useState('');
  const [removingId, remove] = useState('');
  const recipients = item.recipients ?? [];
  const owners = members.filter((member) => member.name === ownerName);
  const available = members.filter(
    (member) =>
      member.id !== userId &&
      !(owners.length === 1 && owners[0].id === member.id) &&
      !recipients.some((recipient) => recipient.id === member.id),
  );
  const selected = available.find((member) => member.id === selectedId);
  const removing = recipients.find((person) => person.id === removingId);

  const update = async (person: IdentityOption, grant: boolean) => {
    if (!(await onChange(person, grant))) return;
    select('');
    remove('');
  };

  return (
    <ItemDialog
      title={'Share ' + item.type}
      icon={Share2}
      cancelLabel={null}
      busy={busy}
      onClose={onClose}
      error={error}
      footer={
        removing ? (
          <>
            <p role="alert" className="w-full font-medium">
              Remove {removing.name}’s edit access to this {item.type}?
            </p>
            <Button variant="ghost" disabled={busy} onClick={() => remove('')}>
              Cancel
            </Button>
            <Button
              disabled={busy}
              variant="destructive"
              onClick={() => void update(removing, false)}
            >
              {busy ? 'Removing…' : 'Remove access'}
            </Button>
          </>
        ) : (
          <>
            {selected ? (
              <span className="mr-auto text-sm font-medium wrap-anywhere max-sm:w-full">
                {selected.name} · Can edit
              </span>
            ) : (
              message && (
                <span
                  role="status"
                  className="mr-auto inline-flex items-center gap-1 text-success-foreground max-sm:w-full"
                >
                  <Check className="size-4" />
                  {message}
                </span>
              )
            )}
            <Button variant="ghost" disabled={busy} onClick={onClose}>
              {selected ? 'Cancel' : 'Done'}
            </Button>
            {available.length > 0 && (
              <Button
                disabled={!selected || busy}
                onClick={() => selected && void update(selected, true)}
              >
                <UserPlus />
                {busy ? 'Sharing…' : 'Share ' + item.type}
              </Button>
            )}
          </>
        )
      }
    >
      <p className="text-base leading-snug font-medium wrap-anywhere">
        {item.summary}
      </p>
      <div className="mt-4 flex gap-2.5 rounded-xl bg-secondary px-3.5 py-3 text-secondary-foreground">
        <LockKeyhole className="mt-0.5 size-4 shrink-0" />
        <p className="text-[13px] leading-5">
          Only this {item.type} is shared. Your colleague can edit it. Meeting
          and transcript access stay the same.
        </p>
      </div>
      {recipients.length > 0 && (
        <section className="mt-5">
          <h4 className="mb-2 font-semibold">
            {item.canReview ? 'Direct shares' : 'Shared by you'} (
            {recipients.length})
          </h4>
          <ul className="divide-y rounded-xl border px-3">
            {recipients.map((person) => (
              <li
                key={person.id}
                className="flex flex-wrap items-center gap-2 py-2"
              >
                <span className="mr-auto font-medium">
                  {person.name}{' '}
                  <span className="text-xs font-normal text-muted-foreground">
                    {person.id}
                  </span>
                </span>
                <span className="text-xs text-muted-foreground">Can edit</span>
                <IconButton
                  icon={UserMinus}
                  size="icon-sm"
                  disabled={busy}
                  className="text-error-foreground"
                  title={'Remove access for ' + person.name}
                  onClick={() => {
                    select('');
                    remove(person.id);
                  }}
                />
              </li>
            ))}
          </ul>
        </section>
      )}
      <fieldset className="mt-5" disabled={busy || !!removing}>
        <legend className="mb-2 font-semibold">Choose a colleague</legend>
        {!available.length ? (
          <p className="text-muted-foreground">
            No other colleagues available.
          </p>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2">
            {available.map((member) => (
              <label
                key={member.id}
                className="flex min-w-0 cursor-pointer items-center gap-2.5 rounded-xl border p-2.5 hover:bg-muted/60 has-checked:border-primary has-checked:bg-secondary has-focus-visible:ring-2 has-focus-visible:ring-ring"
              >
                <span
                  aria-hidden="true"
                  className="grid size-9 shrink-0 place-items-center rounded-full bg-muted text-xs font-semibold text-muted-foreground"
                >
                  {member.name
                    .split(' ')
                    .map((part) => part[0])
                    .slice(0, 2)
                    .join('')}
                </span>
                <span className="min-w-0 flex-1 font-medium wrap-anywhere">
                  {member.name}
                  <span className="block text-xs font-normal text-muted-foreground">
                    {member.id}
                  </span>
                </span>
                <input
                  className="size-4 shrink-0 accent-primary"
                  type="radio"
                  name="person"
                  value={member.id}
                  checked={selectedId === member.id}
                  onChange={() => select(member.id)}
                />
              </label>
            ))}
          </div>
        )}
      </fieldset>
    </ItemDialog>
  );
}
