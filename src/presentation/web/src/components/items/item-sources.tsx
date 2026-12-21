import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AudioLines, ChevronDown } from 'lucide-react';
import { WorkspaceHelper } from '@/helpers';
import { Button } from '@/components/ui';
import type { TranscriptTurn } from '@/components/meetings';

export function ItemSources({
  path,
  positions,
}: {
  path: string;
  positions: number[];
}) {
  const [open, setOpen] = useState(false);
  const transcript = useQuery({
    queryKey: ['transcript', path],
    queryFn: ({ signal }) =>
      WorkspaceHelper.get<TranscriptTurn[]>(path, signal),
    enabled: open,
    retry: false,
    gcTime: 0,
  });
  const turns = transcript.data?.filter((turn) =>
    positions.includes(turn.position),
  );

  return (
    <details
      className="rounded-xl bg-secondary text-secondary-foreground"
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary className="flex cursor-pointer list-none items-center gap-2 rounded-xl px-3 py-2.5 font-medium">
        <AudioLines className="size-4" /> Check transcript
        <span className="text-xs font-normal">
          ({positions.length} {positions.length === 1 ? 'turn' : 'turns'})
        </span>
        <ChevronDown
          className={open ? 'ml-auto size-4 rotate-180' : 'ml-auto size-4'}
        />
      </summary>
      {open && (
        <div className="space-y-3 px-4 pb-4 text-foreground">
          {transcript.isError ? (
            <p role="alert">
              Source unavailable.{' '}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void transcript.refetch()}
              >
                Retry
              </Button>
            </p>
          ) : transcript.isFetching || !turns ? (
            <p role="status">Loading source…</p>
          ) : (
            turns.map((turn) => (
              <blockquote key={turn.position}>
                <p className="mb-1 text-xs font-medium text-secondary-foreground">
                  {turn.speaker} · #{turn.position} ·{' '}
                  {WorkspaceHelper.timestamp(turn.startMs)}
                </p>
                <p className="wrap-anywhere">{turn.text}</p>
              </blockquote>
            ))
          )}
        </div>
      )}
    </details>
  );
}
