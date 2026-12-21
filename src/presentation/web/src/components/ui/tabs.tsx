import { useId, type ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/helpers';
import { Button } from './button';

export function Tabs<Value extends string>({
  label,
  tabs,
  value,
  onChange,
  children,
  className,
}: {
  label: string;
  tabs: readonly {
    value: Value;
    label: string;
    icon: LucideIcon;
    count?: number;
  }[];
  value: Value;
  onChange: (value: Value) => void;
  children: ReactNode;
  className?: string;
}) {
  const id = useId();
  return (
    <>
      <div
        role="tablist"
        aria-label={label}
        className={cn('flex shrink-0 gap-1 rounded-xl bg-muted p-1', className)}
      >
        {tabs.map(({ value: key, label, icon: Icon, count }, index) => (
          <Button
            key={key}
            type="button"
            role="tab"
            id={id + '-tab-' + key}
            aria-selected={value === key}
            aria-controls={id + '-panel-' + key}
            tabIndex={value === key ? 0 : -1}
            variant="ghost"
            className="min-w-0 flex-1 gap-1 rounded-lg px-1 text-xs text-muted-foreground aria-selected:bg-card aria-selected:text-foreground aria-selected:shadow-sm sm:gap-2 sm:px-3 sm:text-sm"
            onClick={() => onChange(key)}
            onKeyDown={(event) => {
              const next = {
                Home: 0,
                End: tabs.length - 1,
                ArrowRight: (index + 1) % tabs.length,
                ArrowLeft: (index + tabs.length - 1) % tabs.length,
              }[event.key];
              if (next === undefined) return;
              event.preventDefault();
              onChange(tabs[next].value);
              document.getElementById(id + '-tab-' + tabs[next].value)?.focus();
            }}
          >
            <Icon aria-hidden="true" className="hidden sm:block" />
            {label}
            {count !== undefined && (
              <span className="rounded-md bg-secondary px-1.5 py-0.5 text-xs font-medium text-secondary-foreground tabular-nums">
                {count}
              </span>
            )}
          </Button>
        ))}
      </div>
      {tabs.map(({ value: key }) => (
        <div
          key={key}
          role="tabpanel"
          hidden={value !== key}
          tabIndex={0}
          id={id + '-panel-' + key}
          aria-labelledby={id + '-tab-' + key}
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain outline-offset-[-2px] focus-visible:outline-ring"
        >
          {value === key && children}
        </div>
      ))}
    </>
  );
}
