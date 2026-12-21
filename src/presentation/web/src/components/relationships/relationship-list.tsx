import { useContext } from 'react';
import { ArrowUpRight, AudioLines, Check, GitBranch, X } from 'lucide-react';
import { IconButton } from '@/components/ui';
import { WorkspaceHelper } from '@/helpers';
import { RelationshipContext } from './relationship-context';

const labels = {
  RESULTS_FROM: ['Results from', 'Led to'],
  SUPERSEDES: ['Supersedes', 'Superseded by'],
  BLOCKS: ['Blocks', 'Waiting for'],
  UPDATES: ['Progress on', 'Progress reported'],
};

export function RelationshipList({ itemId }: { itemId?: string }) {
  const context = useContext(RelationshipContext);
  if (!context) return null;
  const { links, meetingId, open, review, busy } = context;
  const related = links.filter((link) =>
    itemId
      ? link.source.itemId === itemId || link.target.itemId === itemId
      : link.kind === 'UPDATES' && link.source.meetingId === meetingId,
  );
  if (!related.length) return null;

  const rows = (
    <ul
      aria-label={itemId ? 'Related items' : 'Updates on earlier actions'}
      className="divide-y rounded-xl border bg-background/60 text-sm"
    >
      {related.map((link) => {
        const outgoing = !itemId || itemId === link.source.itemId;
        const other = outgoing ? link.target : link.source;
        const label =
          link.reason && !outgoing && link.kind === 'BLOCKS'
            ? 'Depends on'
            : labels[link.kind][outgoing ? 0 : 1];
        const turn = link.evidence[0];
        const target =
          other.itemId && other.type
            ? { id: other.meetingId, view: other.type, itemId: other.itemId }
            : undefined;
        return (
          <li key={link.id} className="space-y-1 px-3 py-2.5">
            <div className="flex items-center justify-between gap-1">
              <span className="flex flex-wrap items-center gap-x-1.5 text-xs font-medium text-secondary-foreground">
                <GitBranch aria-hidden="true" className="size-3.5" />
                {link.reason ? 'Suggested · ' : ''}
                {label}
                <span className="font-normal text-muted-foreground">
                  {other.meetingId} · {WorkspaceHelper.date(other.startedAt)}
                </span>
              </span>
              <div className="flex">
                <IconButton
                  icon={AudioLines}
                  size="icon-sm"
                  title={
                    'View evidence in ' +
                    link.source.meetingId +
                    ' · #' +
                    link.evidence.join(', #')
                  }
                  onClick={() =>
                    open(
                      { id: link.source.meetingId, view: 'transcript', turn },
                      itemId,
                    )
                  }
                />
                {target && (
                  <IconButton
                    icon={ArrowUpRight}
                    size="icon-sm"
                    title={'Open ' + other.type + ' in ' + other.title}
                    onClick={() => open(target, itemId)}
                  />
                )}
              </div>
            </div>
            <p className="leading-snug wrap-anywhere">{other.summary}</p>
            {!itemId && (
              <p className="text-muted-foreground">{link.source.summary}</p>
            )}
            {link.reason && (
              <div className="flex items-center justify-between gap-3 pt-1">
                <p className="text-xs text-muted-foreground">{link.reason}</p>
                <div className="flex">
                  {link.canAccept && (
                    <IconButton
                      size="icon-sm"
                      title="Accept relationship"
                      icon={Check}
                      disabled={busy}
                      onClick={() => review(link, true)}
                    />
                  )}
                  {link.canDismiss && (
                    <IconButton
                      size="icon-sm"
                      title="Dismiss relationship"
                      icon={X}
                      disabled={busy}
                      onClick={() => review(link, false)}
                    />
                  )}
                </div>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
  if (itemId) return rows;
  return (
    <details className="space-y-2">
      <summary className="cursor-pointer rounded-lg border bg-muted/60 px-3 py-2.5 text-sm font-medium text-secondary-foreground hover:bg-secondary">
        Updates on earlier actions ({related.length})
      </summary>
      {rows}
    </details>
  );
}
