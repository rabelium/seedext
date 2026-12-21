import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { X, type LucideIcon } from 'lucide-react';
import { Button, IconButton } from '@/components/ui';

export function ItemDialog({
  title,
  icon: Icon,
  children,
  footer,
  busy,
  dirty = false,
  cancelLabel = 'Cancel',
  onClose,
  error,
}: {
  title: string;
  icon: LucideIcon;
  children: ReactNode;
  footer: ReactNode;
  busy: boolean;
  dirty?: boolean;
  cancelLabel?: string | null;
  onClose: () => void;
  error?: string;
}) {
  const panel = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [discard, setDiscard] = useState(false);

  useLayoutEffect(() => {
    const dialog = panel.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  const close = () => {
    if (busy) return;
    if (dirty) setDiscard(!discard);
    else onClose();
  };

  return (
    <dialog
      ref={panel}
      aria-labelledby={titleId}
      onClick={(event) => {
        if (event.target === event.currentTarget && !discard) close();
      }}
      onCancel={(event) => {
        event.preventDefault();
        event.stopPropagation();
        close();
      }}
      className="fixed inset-0 m-auto max-h-none w-full max-w-[36rem] overflow-hidden border bg-card text-card-foreground shadow-2xl backdrop:bg-navy/55 backdrop:backdrop-blur-xs max-sm:mt-auto max-sm:mb-0 max-sm:rounded-t-2xl sm:rounded-2xl"
    >
      <div className="flex max-h-[min(94dvh,48rem)] flex-col text-sm">
        <header className="flex shrink-0 items-center gap-3 border-b px-5 py-4 sm:px-6">
          <span className="grid size-9 place-items-center rounded-xl bg-secondary text-secondary-foreground">
            <Icon className="size-[18px]" />
          </span>
          <h3
            id={titleId}
            className="flex-1 text-lg font-semibold tracking-tight"
          >
            {title}
          </h3>
          <IconButton icon={X} title="Close" disabled={busy} onClick={close} />
        </header>
        <div
          inert={discard}
          className="min-h-0 overflow-y-auto overscroll-contain px-5 py-5 sm:px-6"
        >
          {children}
        </div>
        {(footer || cancelLabel || error || discard) && (
          <footer className="shrink-0 space-y-3 border-t bg-card px-5 py-4 sm:px-6">
            {discard ? (
              <div className="flex flex-wrap items-center justify-end gap-2">
                <p role="alert" className="mr-auto font-medium">
                  Discard your changes?
                </p>
                <Button
                  autoFocus
                  variant="outline"
                  onClick={() => setDiscard(false)}
                >
                  Keep editing
                </Button>
                <Button variant="destructive" onClick={onClose}>
                  Discard
                </Button>
              </div>
            ) : (
              <>
                {error && (
                  <p role="alert" className="text-error-foreground">
                    {error}
                  </p>
                )}
                <div className="flex flex-wrap items-center justify-end gap-2">
                  {cancelLabel && (
                    <Button variant="ghost" disabled={busy} onClick={close}>
                      {cancelLabel}
                    </Button>
                  )}
                  {footer}
                </div>
              </>
            )}
          </footer>
        )}
      </div>
    </dialog>
  );
}
