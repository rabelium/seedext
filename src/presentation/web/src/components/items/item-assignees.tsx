import { useContext, useId } from 'react';
import { Plus, X } from 'lucide-react';
import { IconButton } from '@/components/ui';
import { ItemContext } from './item-context';

export function ItemAssignees({
  names,
  pending,
  onPending,
  onChange,
}: {
  names: string[];
  pending: string;
  onPending: (name: string) => void;
  onChange: (names: string[]) => void;
}) {
  const { members } = useContext(ItemContext);
  const list = useId();
  const name = pending.trim();
  const duplicate = names.includes(name);
  const add = () => {
    if (!name || duplicate || names.length >= 30) return;
    onChange([...names, name]);
    onPending('');
  };
  return (
    <fieldset className="space-y-2">
      <legend className="mb-2 font-medium">Assignees</legend>
      <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-input bg-background p-1.5 focus-within:ring-2 focus-within:ring-ring/60">
        {names.map((person) => (
          <span
            key={person}
            className="inline-flex max-w-full items-center gap-1 rounded-md bg-secondary pl-2.5 font-medium text-secondary-foreground"
          >
            <span className="wrap-anywhere">{person}</span>
            <IconButton
              icon={X}
              size="icon-sm"
              title={'Remove ' + person}
              onClick={() =>
                onChange(names.filter((value) => value !== person))
              }
            />
          </span>
        ))}
        {names.length < 30 && (
          <div className="flex min-w-0 flex-1 basis-52 items-center gap-1">
            <input
              aria-label="Add assignee"
              maxLength={150}
              className="h-8 min-w-0 flex-1 basis-32 px-1.5 outline-none"
              list={list}
              placeholder="Enter a full name"
              value={pending}
              onChange={(event) => onPending(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  add();
                }
              }}
            />
            <datalist id={list}>
              {members
                .filter((person) => !names.includes(person.name))
                .map((person) => (
                  <option key={person.id} value={person.name} />
                ))}
            </datalist>
            <IconButton
              icon={Plus}
              size="icon-sm"
              disabled={!name || duplicate}
              onClick={add}
              title="Add assignee"
            />
          </div>
        )}
      </div>
      <p className="text-xs text-muted-foreground" aria-live="polite">
        {duplicate
          ? 'Already assigned. Clear the name or enter another.'
          : name
            ? 'Select + or press Enter to include this person.'
            : 'Assigning work doesn’t give someone access to this item.'}
      </p>
    </fieldset>
  );
}
