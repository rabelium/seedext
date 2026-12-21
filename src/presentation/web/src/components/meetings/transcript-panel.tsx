import { useLayoutEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, LoaderCircle, X } from 'lucide-react';
import type { Destination } from '@/components/relationships';
import { Button, IconButton, Tabs } from '@/components/ui';
import { WorkspaceHelper } from '@/helpers';
import type { Extraction } from './extraction.type';
import type { MeetingView } from './meeting-view.type';
import { meetingViews } from './meeting-views';
import { ExtractionResults } from './extraction-results';
import type { MeetingSummary } from './meeting-summary.type';
import type { TranscriptTurn } from './transcript-turn.type';

export function TranscriptPanel({
  meeting,
  initial,
  onOpen,
  onBack,
  meetingsPath,
  onDismiss,
}: {
  meeting: MeetingSummary;
  initial: Destination;
  onOpen: (target: Destination, origin: Destination) => void;
  onBack?: () => void;
  meetingsPath: string;
  onDismiss: () => void;
}) {
  const panel = useRef<HTMLDialogElement>(null);
  const [view, setView] = useState<MeetingView>(initial.view);
  const [evidence, setEvidence] = useState(initial.turn);
  const citedTurn = useRef<HTMLLIElement>(null);
  const base = WorkspaceHelper.meetingPath(meetingsPath, meeting.id);
  const path = base + '/transcript';
  const transcript = useQuery({
    queryKey: ['transcript', path],
    queryFn: ({ signal }) =>
      WorkspaceHelper.get<TranscriptTurn[]>(path, signal),
    enabled: view === 'transcript',
    gcTime: 0,
    retry: false,
  });

  const extractionPath = base + '/extraction';
  const extraction = useQuery({
    queryKey: ['extraction', extractionPath],
    queryFn: ({ signal }) =>
      WorkspaceHelper.get<Extraction>(extractionPath, signal),
    enabled: view !== 'transcript',
    refetchInterval: ({ state }) =>
      !state.error &&
      (state.data?.status === 'processing' || state.data?.status === 'queued')
        ? 1000
        : state.data?.status === 'completed'
          ? 10000
          : false,
    gcTime: 0,
    retry: false,
  });
  const items =
    !extraction.isError && extraction.data?.status === 'completed'
      ? extraction.data.items
      : undefined;
  const tabs = meetingViews.map((tab) => ({
    ...tab,
    count:
      tab.value === 'transcript'
        ? undefined
        : items?.filter((item) => item.type === tab.value).length,
  }));

  useLayoutEffect(() => {
    const dialog = panel.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  const loaded = !!items;
  useLayoutEffect(() => {
    if (!initial.itemId || !loaded || view !== initial.view) return;
    const target = document.getElementById('meeting-item-' + initial.itemId);
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: 'center' });
  }, [initial, loaded, view]);

  const turns = transcript.data;
  useLayoutEffect(() => {
    if (view !== 'transcript' || !evidence || !turns) return;
    const turn = citedTurn.current;
    turn?.focus({ preventScroll: true });
    turn?.scrollIntoView({ block: 'center' });
  }, [view, evidence, turns]);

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
        <header className="flex shrink-0 items-start justify-between gap-3 px-4 pt-4 pb-4 sm:px-8 sm:pt-6">
          {onBack && (
            <IconButton
              title="Back to previous item"
              icon={ArrowLeft}
              onClick={onBack}
            />
          )}
          <div className="flex-1">
            <h2
              id="transcript-title"
              className="text-xl leading-tight font-semibold tracking-tight sm:text-2xl"
            >
              {meeting.title}
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">
              {WorkspaceHelper.date(meeting.startedAt)} ·{' '}
              {WorkspaceHelper.duration(meeting.durationMinutes)}
            </p>
          </div>
          <IconButton icon={X} title="Close meeting" onClick={onDismiss} />
        </header>
        <Tabs
          label="Meeting view"
          tabs={tabs}
          value={view}
          className="mx-4 sm:mx-8"
          onChange={(next) => {
            setEvidence(undefined);
            setView(next);
          }}
        >
          {view !== 'transcript' ? (
            <ExtractionResults
              query={extraction}
              type={view}
              meeting={meeting}
              meetingsPath={meetingsPath}
              open={(target, itemId) =>
                onOpen(target, { id: meeting.id, view, itemId })
              }
              onEvidence={(position) => {
                setEvidence(position);
                setView('transcript');
              }}
            />
          ) : transcript.isError ? (
            <div
              role="alert"
              className="flex flex-col items-center gap-4 p-10 text-sm"
            >
              This transcript is unavailable.
              <Button
                variant="outline"
                onClick={() => void transcript.refetch()}
              >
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
              className="space-y-6 px-5 py-6 sm:px-8"
            >
              {turns.map((turn) => (
                <li
                  key={turn.position}
                  ref={turn.position === evidence ? citedTurn : undefined}
                  tabIndex={turn.position === evidence ? -1 : undefined}
                  className={
                    turn.position === evidence
                      ? 'rounded-md bg-secondary ring-8 ring-secondary outline-none'
                      : '[content-visibility:auto] [contain-intrinsic-size:auto_100px]'
                  }
                >
                  <div className="mb-1.5 flex items-baseline gap-2.5">
                    <span className="text-sm font-semibold text-secondary-foreground">
                      {turn.speaker}
                    </span>
                    <span className="text-xs text-muted-foreground tabular-nums">
                      #{turn.position} ·{' '}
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
        </Tabs>
      </div>
    </dialog>
  );
}
