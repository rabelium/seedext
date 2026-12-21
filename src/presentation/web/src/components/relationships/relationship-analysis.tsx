import { useContext } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowUpRight, RefreshCw } from 'lucide-react';
import { IconButton } from '@/components/ui';
import { WorkspaceHelper } from '@/helpers';
import type { AnalysisPath } from './analysis-path.type';
import { RelationshipContext } from './relationship-context';

const headings = {
  prerequisite: 'Open prerequisites',
  dependent: 'Affected actions',
  earlier: 'Earlier decisions',
  later: 'Later decisions',
  outcome: 'Open actions from these decisions',
};

export function RelationshipAnalysis({
  itemId,
  type,
  preview = false,
  onNavigate,
}: {
  itemId: string;
  type: 'action' | 'decision';
  preview?: boolean;
  onNavigate?: () => void;
}) {
  const context = useContext(RelationshipContext);
  const url = context?.path + '/' + encodeURIComponent(itemId) + '/analysis';
  const analysis = useQuery({
    queryKey: ['relationships', url],
    queryFn: ({ signal }) => WorkspaceHelper.get<AnalysisPath[]>(url, signal),
    enabled: !!context,
    gcTime: 0,
    retry: false,
    refetchInterval: 10000,
  });
  if (!context) return null;
  if (analysis.isError)
    return (
      <div
        role="alert"
        className="flex items-center justify-between gap-2 text-error-foreground"
      >
        Couldn’t check related items.
        <IconButton
          title="Retry analysis"
          icon={RefreshCw}
          size="icon-sm"
          onClick={() => void analysis.refetch()}
        />
      </div>
    );
  if (!analysis.data) return <p role="status">Checking related items…</p>;
  const paths = preview
    ? analysis.data.filter((path) => path.kind === 'dependent')
    : analysis.data;
  if (!paths.length)
    return (
      <p className="text-muted-foreground">
        {preview
          ? 'No visible open actions depend on this action.'
          : type === 'action'
            ? 'No open dependencies are visible for this action.'
            : 'No earlier or later decisions or open actions are visible.'}
      </p>
    );
  const earlier = new Set(
    paths
      .filter((path) => path.kind === 'earlier')
      .map((path) => path.steps.at(-1)!.itemId),
  );
  return (
    <div className="space-y-5">
      {Object.entries(headings).map(([kind, heading]) => {
        const rows = paths.filter((path) => path.kind === kind);
        if (!rows.length) return null;
        if (kind === 'earlier' || kind === 'later') {
          rows.sort(
            (a, b) =>
              Date.parse(a.steps.at(-1)!.startedAt) -
              Date.parse(b.steps.at(-1)!.startedAt),
          );
        }
        return (
          <section key={kind} aria-label={heading} className="space-y-2">
            <h4 className="font-semibold">
              {heading}{' '}
              <span className="text-muted-foreground">({rows.length})</span>
            </h4>
            {kind === 'dependent' && (
              <p className="text-xs leading-relaxed text-muted-foreground">
                Cancellation flags direct dependencies for review. Dependent
                actions keep their status and deadline.
              </p>
            )}
            <ol className="divide-y overflow-hidden rounded-xl border">
              {rows.map(({ steps }) => {
                const end = steps.at(-1)!;
                const via = steps.slice(0, -1);
                const origin = via.at(-1);
                let label = via.length ? steps.length + ' steps' : 'Direct';
                if (kind === 'outcome') {
                  label = !origin
                    ? 'This decision'
                    : earlier.has(origin.itemId)
                      ? 'Earlier decision'
                      : 'Later decision';
                }
                return (
                  <li
                    key={end.itemId}
                    className="space-y-1 px-3 py-2 odd:bg-card even:bg-muted/70"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-muted-foreground">
                        <span className="font-medium text-secondary-foreground">
                          {label}
                        </span>
                        {' · '}
                        {end.meetingId} · {WorkspaceHelper.date(end.startedAt)}
                      </span>
                      {onNavigate && (
                        <IconButton
                          title={
                            'Open ' +
                            end.type +
                            ' in ' +
                            end.title +
                            ' · ' +
                            end.summary
                          }
                          icon={ArrowUpRight}
                          size="icon-sm"
                          onClick={() => {
                            onNavigate();
                            context.open(
                              {
                                id: end.meetingId,
                                view: end.type,
                                itemId: end.itemId,
                              },
                              itemId,
                            );
                          }}
                        />
                      )}
                    </div>
                    <p className="wrap-anywhere">{end.summary}</p>
                    {!!via.length && (
                      <p className="text-xs leading-relaxed wrap-anywhere text-muted-foreground">
                        Via{' '}
                        {via
                          .map((step) => step.meetingId + ' · ' + step.summary)
                          .join(' → ')}
                      </p>
                    )}
                  </li>
                );
              })}
            </ol>
          </section>
        );
      })}
    </div>
  );
}
