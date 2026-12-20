import type { ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import type { IdentityOption } from './identity-option.type';

export function IdentitySelect({
  label,
  icon,
  options,
  value,
  onChange,
}: {
  label: string;
  icon: ReactNode;
  options: IdentityOption[] | undefined;
  value: string;
  onChange: (id: string) => void;
}) {
  const selected = options?.find((option) => option.id === value);
  return (
    <label className="grid min-w-0 gap-2 text-sm font-medium">
      {label}
      <span className="relative flex min-h-15 min-w-0 items-center gap-3 rounded-xl border border-primary/15 bg-card px-3.5 py-2 text-card-foreground shadow-xs transition-colors hover:border-primary/45 focus-within:outline-2 focus-within:outline-ring dark:border-white/15">
        <span
          aria-hidden="true"
          className="flex size-6 shrink-0 items-center justify-center text-secondary-foreground"
        >
          {icon}
        </span>
        <span aria-hidden="true" className="flex-1 min-w-0">
          <span className="block text-[0.95rem] leading-tight">
            {selected?.name ?? (options ? 'None available' : 'Loading…')}
          </span>
          {selected && (
            <span className="mt-0.5 block font-mono text-xs font-normal text-muted-foreground">
              {selected.id}
            </span>
          )}
        </span>
        <ChevronDown
          aria-hidden="true"
          className="size-4 shrink-0 text-muted-foreground"
        />
        <select
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-default"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          disabled={!options?.length}
        >
          {!options?.length && (
            <option value="">{options ? 'None available' : 'Loading…'}</option>
          )}
          {options?.map((option) => (
            <option key={option.id} value={option.id}>
              {option.name} ({option.id})
            </option>
          ))}
        </select>
      </span>
    </label>
  );
}
