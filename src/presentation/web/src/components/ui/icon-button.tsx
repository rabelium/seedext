import type { ComponentProps } from 'react';
import type { LucideIcon } from 'lucide-react';
import { Button } from './button';

export function IconButton({
  icon: Icon,
  title,
  badge,
  size = 'icon',
  variant = 'ghost',
  ...props
}: Omit<
  ComponentProps<typeof Button>,
  'asChild' | 'children' | 'size' | 'type'
> & {
  icon: LucideIcon;
  title: string;
  badge?: number;
  size?: 'icon' | 'icon-sm';
}) {
  return (
    <Button
      type="button"
      size={size}
      variant={variant}
      title={title}
      aria-label={title}
      {...props}
    >
      <Icon aria-hidden="true" />
      {badge !== undefined && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -top-1.5 -right-1.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold tabular-nums text-primary-foreground ring-2 ring-card"
        >
          {badge > 9 ? '9+' : badge}
        </span>
      )}
    </Button>
  );
}
