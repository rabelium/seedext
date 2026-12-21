import { useState } from 'react';
import {
  Building2,
  Clock3,
  Crown,
  Share2,
  UserRound,
  Users,
} from 'lucide-react';
import type { Destination } from '@/components/relationships';
import { IconButton } from '@/components/ui';
import { cn, WorkspaceHelper } from '@/helpers';
import type { MeetingSummary } from './meeting-summary.type';
import { meetingViews } from './meeting-views';
import { TranscriptPanel } from './transcript-panel';

const access = {
  owner: {
    label: 'Owner',
    icon: Crown,
    style: 'bg-secondary text-secondary-foreground',
  },
  participant: {
    label: 'Participant',
    icon: Users,
    style: 'bg-violet-500/10 text-violet-700 dark:text-violet-300',
  },
  shared: {
    label: 'Shared',
    icon: Share2,
    style: 'bg-teal-500/10 text-teal-800 dark:text-teal-300',
  },
};

export function MeetingList({
  meetings,
  meetingsPath,
}: {
  meetings: MeetingSummary[];
  meetingsPath: string;
}) {
  const [history, setHistory] = useState<Destination[]>([]);
  const selection = history.at(-1);
  const selected = meetings.find((meeting) => meeting.id === selection?.id);
  return (
    <>
      <table className="block w-full text-left text-sm lg:table">
        <thead className="hidden border-b bg-muted/40 text-muted-foreground lg:table-header-group">
          <tr>
            <th className="py-3.5 pl-5 pr-2 font-medium whitespace-nowrap">
              ID
            </th>
            <th className="px-3 font-medium">Meeting</th>
            <th className="px-3 font-medium">Organization</th>
            <th className="px-3 font-medium">Owner</th>
            <th className="px-3 font-medium">Date</th>
            <th className="px-3 font-medium">Duration</th>
            <th className="px-3 font-medium">Access</th>
            <th scope="col" className="pr-5 pl-3 text-center font-medium">
              Actions
            </th>
          </tr>
        </thead>
        <tbody className="block divide-y lg:table-row-group">
          {meetings.map((meeting) => {
            const badge = access[meeting.access];
            const counts = {
              action: meeting.actionCount,
              decision: meeting.decisionCount,
              transcript: undefined,
            };
            return (
              <tr
                key={meeting.id}
                className="group relative grid grid-cols-[auto_1fr] items-center gap-3 px-4 py-5 transition-colors hover:bg-secondary/50 focus-within:bg-secondary/50 lg:table-row"
              >
                <td className="col-span-2 lg:pl-5 lg:pr-2">
                  <span className="rounded-md bg-secondary px-2 py-1 font-mono text-xs font-medium whitespace-nowrap text-secondary-foreground">
                    {meeting.id}
                  </span>
                </td>
                <th
                  scope="row"
                  className="col-span-2 text-[0.95rem] leading-snug font-medium tracking-tight group-hover:text-secondary-foreground lg:px-3 lg:py-5"
                >
                  {meeting.title}
                </th>
                <td className="col-span-2 text-xs text-muted-foreground lg:px-3 lg:text-sm">
                  <span className="flex items-center gap-1.5 lg:min-w-25">
                    <Building2
                      aria-hidden="true"
                      className="size-3.5 lg:hidden"
                    />
                    {meeting.organizationName}
                  </span>
                </td>
                <td className="col-span-2 text-xs text-muted-foreground lg:px-3 lg:text-sm">
                  <span className="flex items-center gap-1.5">
                    <UserRound
                      aria-hidden="true"
                      className="size-3.5 lg:hidden"
                    />
                    <span className="lg:hidden">Owned by</span>
                    {meeting.ownerName}
                  </span>
                </td>
                <td className="text-xs whitespace-nowrap text-muted-foreground lg:px-3 lg:text-sm">
                  <time dateTime={meeting.startedAt}>
                    {WorkspaceHelper.date(meeting.startedAt)}
                  </time>
                </td>
                <td className="text-xs whitespace-nowrap text-muted-foreground lg:px-3 lg:text-sm">
                  <span className="flex items-center gap-1.5">
                    <Clock3 className="size-3.5" />
                    {WorkspaceHelper.duration(meeting.durationMinutes)}
                  </span>
                </td>
                <td className="lg:px-3">
                  <span
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium',
                      badge.style,
                    )}
                  >
                    <badge.icon className="size-3.5" />
                    {badge.label}
                  </span>
                </td>
                <td className="text-right whitespace-nowrap lg:pr-5 lg:pl-3 lg:text-center">
                  <div className="inline-flex gap-2.5">
                    {meetingViews.map(({ value, label, icon: Icon }) => (
                      <IconButton
                        icon={Icon}
                        key={value}
                        variant="outline"
                        className={cn(
                          'border-primary/20 bg-card text-secondary-foreground hover:text-secondary-foreground',
                          value === 'transcript'
                            ? 'after:absolute after:inset-0'
                            : 'relative',
                        )}
                        title={'View ' + label.toLowerCase()}
                        badge={counts[value]}
                        aria-label={
                          label +
                          ' for ' +
                          meeting.title +
                          (counts[value] === undefined
                            ? ''
                            : ' (' + counts[value] + ')')
                        }
                        aria-haspopup="dialog"
                        onClick={() =>
                          setHistory([{ id: meeting.id, view: value }])
                        }
                      />
                    ))}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {selected && selection && (
        <TranscriptPanel
          meeting={selected}
          key={history.length}
          initial={selection}
          onOpen={(target, origin) =>
            setHistory([...history.slice(0, -1), origin, target])
          }
          onBack={
            history.length > 1
              ? () => setHistory(history.slice(0, -1))
              : undefined
          }
          meetingsPath={meetingsPath}
          onDismiss={() => setHistory([])}
        />
      )}
    </>
  );
}
