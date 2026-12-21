import type { ComponentProps } from 'react';
import { ItemCard } from './item-card';
import type { Item } from './item.type';

export function ItemList({
  items,
  ...props
}: { items: Item[] } & Omit<ComponentProps<typeof ItemCard>, 'item'>) {
  return (
    <ol className="divide-y overflow-hidden rounded-2xl border bg-card shadow-xs">
      {items.map((item) => (
        <li key={item.id} className="even:bg-muted/50">
          <ItemCard item={item} {...props} />
        </li>
      ))}
    </ol>
  );
}
