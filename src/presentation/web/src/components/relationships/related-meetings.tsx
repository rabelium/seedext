import { useContext } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { IconButton } from '@/components/ui';
import { WorkspaceHelper } from '@/helpers';
import { RelationshipContext } from './relationship-context';

export function RelatedMeetings() {
  const context = useContext(RelationshipContext);
  if (!context) return null;
  const { links, meetingId, open } = context;
  const meetings = new Map<string, typeof links>();
  for (const link of links) {
    if (link.source.meetingId === link.target.meetingId) continue;
    const id =
      link.source.meetingId === meetingId
        ? link.target.meetingId
        : link.source.meetingId;
    const group = meetings.get(id);
    if (group) group.push(link);
    else meetings.set(id, [link]);
  }
  if (!meetings.size) return null;
  const entries = [...meetings]
    .map(([id, group]) => {
      const first = group.find((link) => !link.reason) ?? group[0];
      const other = first.source.meetingId === id ? first.source : first.target;
      return { id, other, first, count: group.length };
    })
    .sort((a, b) => a.other.startedAt.localeCompare(b.other.startedAt));
  return (
    <details className="rounded-xl border bg-card text-sm">
      <summary className="cursor-pointer rounded-xl px-4 py-3 font-medium text-secondary-foreground hover:bg-muted/60">
        Related meetings ({meetings.size})
      </summary>
      <ul className="divide-y border-t">
        {entries.map(({ id, other, first, count }) => (
          <li
            key={id}
            className="flex items-center justify-between gap-3 px-4 py-2.5"
          >
            <div className="min-w-0">
              <p className="font-medium wrap-anywhere">{other.title}</p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                <time dateTime={other.startedAt}>
                  {WorkspaceHelper.date(other.startedAt)}
                </time>{' '}
                · {id} · {count} {count === 1 ? 'link' : 'links'}
                {first.reason ? ' · Suggested' : ''}
              </p>
            </div>
            <IconButton
              title={'Open related meeting ' + id + ' · ' + other.title}
              icon={ArrowUpRight}
              size="icon-sm"
              onClick={() =>
                open(
                  other.itemId && other.type
                    ? { id, view: other.type, itemId: other.itemId }
                    : { id, view: 'transcript', turn: first.evidence[0] },
                )
              }
            />
          </li>
        ))}
      </ul>
    </details>
  );
}
