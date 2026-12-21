import type { ComponentProps } from 'react';
import { ItemCard } from './item-card';
import type { Item } from './item.type';

export function ItemList({
  items,
  ...props
}: { items: Item[] } & Omit<ComponentProps<typeof ItemCard>, 'item'>) {
  return (
    <ol className="divide-y overflow-hidden rounded-2xl border shadow-xs">
      {items.map((item) => (
        <li key={item.id} className="px-4 odd:bg-card even:bg-muted/80 sm:px-5">
          <ItemCard item={item} {...props} />
        </li>
      ))}
    </ol>
  );
}
