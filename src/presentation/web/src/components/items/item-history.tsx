import { ItemDraftHelper } from '@/helpers';
import type { Item } from './item.type';
import type { ItemFields } from './item-fields.type';

export function ItemHistory({ item }: { item: Item }) {
  if (!item.history?.length) return null;
  return (
    <ol
      aria-label="Item history"
      className="mt-3 divide-y rounded-xl border bg-muted/20 px-4 text-sm"
    >
      {item.history.map(({ actor, at, before, after, transition }) => (
        <li key={at} className="space-y-2 py-3">
          <p className="font-medium">
            {actor}{' '}
            <time
              className="ml-1 text-xs font-normal text-muted-foreground"
              dateTime={at}
            >
              {new Date(at).toLocaleString()}
            </time>
          </p>
          {transition && (
            <div>
              <p className="text-xs font-medium text-muted-foreground">
                Work status
              </p>
              <span className="capitalize">{transition.from}</span> →{' '}
              <span className="capitalize">{transition.to}</span>
              {transition.override && (
                <p className="text-xs text-muted-foreground">
                  Completed with open prerequisites
                </p>
              )}
            </div>
          )}
          {(
            Object.keys(
              ItemDraftHelper.changes(before, after),
            ) as (keyof ItemFields)[]
          ).map((key) => (
            <div key={key} className="wrap-anywhere">
              <p className="text-xs font-medium text-muted-foreground">
                {ItemDraftHelper.label(item.type, key)}
              </p>
              <del className="text-muted-foreground">
                {ItemDraftHelper.display(item.type, key, before[key])}
              </del>{' '}
              → {ItemDraftHelper.display(item.type, key, after[key])}
            </div>
          ))}
        </li>
      ))}
    </ol>
  );
}
