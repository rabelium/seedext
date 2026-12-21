import { useContext, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Button, Tabs } from '@/components/ui';
import { WorkspaceHelper } from '@/helpers';
import { ItemList } from './item-list';
import { itemViews } from './item-views';
import { ItemContext } from './item-context';
import type { Item } from './item.type';

export function SharedItems() {
  const { path, userId } = useContext(ItemContext);
  const [view, setView] = useState<Item['type']>('action');
  const query = useQuery({
    queryKey: ['shared-items', path],
    queryFn: ({ signal }) => WorkspaceHelper.get<Item[]>(path, signal),
    enabled: !!userId,
    retry: false,
    refetchInterval: ({ state }) => (state.data?.length ? 10000 : false),
    gcTime: 0,
  });
  if (query.isError)
    return (
      <div role="alert" className="mt-5 text-sm">
        Couldn’t load shared items.{' '}
        <Button variant="link" onClick={() => void query.refetch()}>
          Try again
        </Button>
      </div>
    );
  if (!query.data?.length) return null;
  const items = query.data;
  const tabs = itemViews.map((tab) => ({
    ...tab,
    count: items.filter((item) => item.type === tab.value).length,
  }));
  return (
    <section aria-label="Shared with me" className="mt-8">
      <h2 className="mb-3 text-xl font-semibold tracking-tight">
        Shared with me
      </h2>
      {tabs.every((tab) => tab.count > 0) ? (
        <Tabs
          label="Shared items"
          tabs={tabs}
          value={view}
          onChange={setView}
          className="mb-3 max-w-sm"
        >
          <ItemList items={items.filter((item) => item.type === view)} />
        </Tabs>
      ) : (
        <ItemList items={items} />
      )}
    </section>
  );
}
