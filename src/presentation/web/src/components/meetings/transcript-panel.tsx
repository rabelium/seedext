import { useLayoutEffect, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AudioLines, LoaderCircle, X } from 'lucide-react';
import { Button } from '@/components/ui';
import { WorkspaceHelper } from '@/helpers';
import type { MeetingSummary } from './meeting-summary.type';
import type { TranscriptTurn } from './transcript-turn.type';

export function TranscriptPanel({
  meeting,
  meetingsPath,
  onDismiss,
}: {
  meeting: MeetingSummary;
  meetingsPath: string;
  onDismiss: () => void;
}) {
  const panel = useRef<HTMLDialogElement>(null);
  const path =
    meetingsPath + '/' + encodeURIComponent(meeting.id) + '/transcript';
  const transcript = useQuery({
    queryKey: ['transcript', path],
    queryFn: ({ signal }) =>
      WorkspaceHelper.get<TranscriptTurn[]>(path, signal),
    gcTime: 0,
    retry: false,
  });

  useLayoutEffect(() => {
    const dialog = panel.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  const turns = transcript.data;

  return (
    <dialog
      ref={panel}
      aria-labelledby="transcript-title"
      onCancel={onDismiss}
      onClick={(event) => {
        if (event.target === event.currentTarget) onDismiss();
      }}
      className="fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-none w-full max-w-2xl bg-card text-card-foreground shadow-2xl backdrop:bg-navy/45 backdrop:backdrop-blur-[2px]"
    >
      <div className="flex h-full flex-col">
        <header className="shrink-0 border-b px-5 pt-4 pb-5 sm:px-8 sm:pt-6">
          <div className="flex items-center justify-between gap-3">
            <span className="inline-flex items-center gap-2 text-sm font-medium text-secondary-foreground">
              <AudioLines className="size-4" /> Transcript
            </span>
            <Button
              size="icon"
              variant="ghost"
              aria-label="Close transcript"
              onClick={onDismiss}
            >
              <X />
            </Button>
          </div>
          <h2
            id="transcript-title"
            className="mt-2 text-xl leading-tight font-semibold tracking-tight sm:text-2xl"
          >
            {meeting.title}
          </h2>
          <p className="mt-2 text-sm text-muted-foreground">
            {WorkspaceHelper.date(meeting.startedAt)} ·{' '}
            {WorkspaceHelper.duration(meeting.durationMinutes)}
          </p>
        </header>
        {transcript.isError ? (
          <div
            role="alert"
            className="flex flex-col items-center gap-4 p-10 text-sm"
          >
            This transcript is unavailable.
            <Button variant="outline" onClick={() => void transcript.refetch()}>
              Try again
            </Button>
          </div>
        ) : !turns ? (
          <p
            role="status"
            className="flex items-center justify-center gap-2 p-10 text-sm text-muted-foreground"
          >
            <LoaderCircle className="size-4 motion-safe:animate-spin" />
            Loading transcript…
          </p>
        ) : !turns.length ? (
          <p
            role="status"
            className="p-10 text-center text-sm text-muted-foreground"
          >
            This meeting has no transcript yet.
          </p>
        ) : (
          <ol
            aria-label="Transcript turns"
            tabIndex={0}
            className="min-h-0 flex-1 space-y-6 overflow-y-auto overscroll-contain px-5 py-6 outline-offset-[-2px] focus-visible:outline-ring sm:px-8"
          >
            {turns.map((turn) => (
              <li
                key={turn.position}
                className="[content-visibility:auto] [contain-intrinsic-size:auto_100px]"
              >
                <div className="mb-1.5 flex items-baseline gap-2.5">
                  <span className="text-sm font-semibold text-secondary-foreground">
                    {turn.speaker}
                  </span>
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {WorkspaceHelper.timestamp(turn.startMs)}
                  </span>
                </div>
                <p className="text-[0.95rem] leading-relaxed wrap-anywhere whitespace-pre-wrap">
                  {turn.text}
                </p>
              </li>
            ))}
          </ol>
        )}
      </div>
    </dialog>
  );
}
