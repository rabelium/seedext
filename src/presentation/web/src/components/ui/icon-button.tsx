import type { ComponentProps } from 'react';
import type { LucideIcon } from 'lucide-react';
import { Button } from './button';

export function IconButton({
  icon: Icon,
  title,
  size = 'icon',
  variant = 'ghost',
  ...props
}: Omit<
  ComponentProps<typeof Button>,
  'asChild' | 'children' | 'size' | 'type'
> & {
  icon: LucideIcon;
  title: string;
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
    </Button>
  );
}
