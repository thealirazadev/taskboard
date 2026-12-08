import {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';
import type { ReactNode } from 'react';

import { useBoardState } from '../hooks/useBoardState';
import { boardReducer } from './boardReducer';
import { restoreAction, restoredHeadingId } from './undo';
import type { DeletedItem } from './undo';

export interface UndoContextValue {
  /** The most recent deletion that can still be undone. */
  lastDeleted: DeletedItem | null;
  /** Remembers a deletion so it can be undone; replaces any older one. */
  offerUndo: (item: DeletedItem) => void;
  undo: () => void;
  dismissUndo: () => void;
}

export const UndoContext = createContext<UndoContextValue | null>(null);

function isTextEntryTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }

  return (
    target.isContentEditable ||
    target.closest(
      'input, textarea, select, [role="dialog"], [role="alertdialog"]',
    ) !== null
  );
}

interface UndoProviderProps {
  children: ReactNode;
}

/** Keeps the last deleted card or column so one click (or Ctrl/Cmd+Z outside
 * a text field) puts it back in its original position. */
export function UndoProvider({ children }: UndoProviderProps) {
  const { state, dispatch, showError } = useBoardState();
  const [lastDeleted, setLastDeleted] = useState<DeletedItem | null>(null);
  const [focusTargetId, setFocusTargetId] = useState<string | null>(null);

  const offerUndo = useCallback((item: DeletedItem) => {
    setLastDeleted(item);
  }, []);

  const dismissUndo = useCallback(() => {
    setLastDeleted(null);
  }, []);

  const undo = useCallback(() => {
    if (!lastDeleted) {
      return;
    }

    setLastDeleted(null);
    const action = restoreAction(lastDeleted, Date.now());
    // The reducer returns the same object when it refuses a change, for
    // example when the card's column has since been deleted too.
    if (boardReducer(state, action) === state) {
      showError(
        lastDeleted.kind === 'card'
          ? 'The card could not be restored because its column no longer exists.'
          : 'The column could not be restored because its board has changed.',
      );
      return;
    }

    dispatch(action);
    // The offer outlives a board switch. Show the board the item went back
    // to, or the restore happens out of sight and focus has nowhere to go.
    if (state.activeBoardId !== lastDeleted.boardId) {
      dispatch({ type: 'SWITCH_BOARD', boardId: lastDeleted.boardId });
    }
    setFocusTargetId(restoredHeadingId(lastDeleted));
  }, [dispatch, lastDeleted, showError, state]);

  // The restored heading only exists after the board re-renders.
  useEffect(() => {
    if (!focusTargetId) {
      return;
    }
    document.getElementById(focusTargetId)?.focus();
    setFocusTargetId(null);
  }, [focusTargetId]);

  useEffect(() => {
    if (!lastDeleted) {
      return;
    }

    function handleKeyDown(event: KeyboardEvent): void {
      if (
        event.key.toLowerCase() !== 'z' ||
        !(event.ctrlKey || event.metaKey) ||
        event.shiftKey ||
        event.altKey ||
        isTextEntryTarget(event.target)
      ) {
        return;
      }

      event.preventDefault();
      undo();
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [lastDeleted, undo]);

  const value = useMemo(
    () => ({ lastDeleted, offerUndo, undo, dismissUndo }),
    [lastDeleted, offerUndo, undo, dismissUndo],
  );

  return <UndoContext.Provider value={value}>{children}</UndoContext.Provider>;
}
