import { useUndo } from '../../hooks/useUndo';
import { describeDeletedItem } from '../../state/undo';

/** Offers to undo the last deletion. The live region stays mounted so screen
 * readers announce each new message. */
export function UndoBar() {
  const { lastDeleted, undo, dismissUndo } = useUndo();

  return (
    <div role="status" aria-live="polite">
      {lastDeleted ? (
        <div className="mb-4 flex flex-col gap-3 rounded-md border border-border bg-surface p-3 text-sm sm:flex-row sm:items-center sm:justify-between">
          <p className="break-words text-foreground">
            {describeDeletedItem(lastDeleted)}
          </p>
          <div className="flex shrink-0 gap-2">
            <button
              type="button"
              onClick={undo}
              aria-keyshortcuts="Control+Z Meta+Z"
              className="min-h-10 rounded-md bg-accent px-4 py-2 font-medium text-accent-contrast hover:bg-accent-hover"
            >
              Undo
            </button>
            <button
              type="button"
              onClick={dismissUndo}
              aria-label="Dismiss undo"
              className="min-h-10 rounded-md border border-border bg-surface px-4 py-2 font-medium hover:bg-background"
            >
              Dismiss
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
