import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import type { Dispatch } from 'react';

import { logger } from '../lib/logger';
import type { BoardAction } from '../state/boardActions';
import { boardReducer, createEmptyState } from '../state/boardReducer';
import { adoptExternalState } from '../state/externalState';
import { BOARD_STORAGE_KEY } from '../storage/constants';
import {
  clearPersistedState,
  loadPersistedState,
  persistState,
} from '../storage/persistence';
import type { PersistenceError } from '../storage/persistence';
import type { PersistedState } from '../types/board';

type StorageMode = 'writable' | 'memory-only' | 'awaiting-reset';

export interface BoardNotice {
  message: string;
  canReset: boolean;
  isDismissible: boolean;
}

interface InitialStorageState {
  state: PersistedState;
  mode: StorageMode;
  notice: BoardNotice | null;
}

export interface BoardStorageValue {
  state: PersistedState;
  dispatch: Dispatch<BoardAction>;
  notice: BoardNotice | null;
  dismissNotice: () => void;
  showError: (message: string) => void;
  resetStorage: () => void;
  /** Replaces all board data, for example from an import the user confirmed. */
  replaceState: (state: PersistedState) => void;
}

function isUnavailableStorageError(error: PersistenceError): boolean {
  return (
    error.kind === 'storage' &&
    (error.error.kind === 'unavailable' || error.error.kind === 'failed')
  );
}

function createWriteNotice(error: PersistenceError): BoardNotice {
  if (error.kind === 'storage' && error.error.kind === 'quota') {
    return {
      message:
        'Browser storage is full, so recent changes are not being saved. Export your data, then shorten long descriptions or delete cards you no longer need.',
      canReset: false,
      isDismissible: true,
    };
  }

  if (isUnavailableStorageError(error)) {
    return {
      message:
        'Local storage is unavailable. Changes will stay in this tab only.',
      canReset: false,
      isDismissible: true,
    };
  }

  return {
    message: 'Recent changes could not be saved. They remain open in this tab.',
    canReset: false,
    isDismissible: true,
  };
}

function loadInitialStorageState(): InitialStorageState {
  const result = loadPersistedState();
  if (result.ok) {
    return {
      state: result.value ?? createEmptyState(),
      mode: 'writable',
      notice: null,
    };
  }

  logger.warn('Board storage could not be loaded.', { error: result.error });

  if (isUnavailableStorageError(result.error)) {
    return {
      state: createEmptyState(),
      mode: 'memory-only',
      notice: createWriteNotice(result.error),
    };
  }

  return {
    state: createEmptyState(),
    mode: 'awaiting-reset',
    notice: {
      message:
        'Saved board data could not be opened. Start fresh to use this board again.',
      canReset: true,
      isDismissible: false,
    },
  };
}

export function useBoardStorage(): BoardStorageValue {
  const initialStorageStateRef = useRef<InitialStorageState>();
  if (!initialStorageStateRef.current) {
    initialStorageStateRef.current = loadInitialStorageState();
  }

  const initialStorageState = initialStorageStateRef.current;
  const [state, dispatch] = useReducer(boardReducer, initialStorageState.state);
  const [mode, setMode] = useState<StorageMode>(initialStorageState.mode);
  const [notice, setNotice] = useState<BoardNotice | null>(
    initialStorageState.notice,
  );
  const lastPersistedStateRef = useRef(state);

  useEffect(() => {
    if (mode !== 'writable' || state === lastPersistedStateRef.current) {
      return;
    }

    const result = persistState(state);
    if (result.ok) {
      lastPersistedStateRef.current = state;
      setNotice(null);
      return;
    }

    logger.error('Board storage could not be updated.', {
      error: result.error,
    });
    setNotice(createWriteNotice(result.error));
    if (isUnavailableStorageError(result.error)) {
      setMode('memory-only');
    }
  }, [mode, state]);

  // Another tab that writes board data fires a `storage` event here. Without
  // adopting it, this tab's next write would silently overwrite those edits.
  const stateRef = useRef(state);
  stateRef.current = state;
  useEffect(() => {
    if (mode === 'memory-only' || typeof window === 'undefined') {
      return undefined;
    }

    function handleStorage(event: StorageEvent): void {
      // A null key means the other tab cleared all of storage.
      if (event.key !== null && event.key !== BOARD_STORAGE_KEY) {
        return;
      }

      // Read storage back instead of trusting event.newValue, so the data
      // goes through the same migration and validation as a normal load.
      const result = loadPersistedState();
      if (!result.ok) {
        logger.warn('Board data saved by another tab could not be loaded.', {
          error: result.error,
        });
        return;
      }

      const nextState = adoptExternalState(
        stateRef.current,
        result.value ?? createEmptyState(),
      );
      // Storage already holds this data, so the persist effect must not
      // write it straight back.
      lastPersistedStateRef.current = nextState;
      dispatch({ type: 'REPLACE_STATE', state: nextState });
      if (mode === 'awaiting-reset') {
        setMode('writable');
        setNotice(null);
      }
    }

    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, [mode]);

  const dismissNotice = useCallback(() => {
    setNotice((currentNotice) =>
      currentNotice?.isDismissible ? null : currentNotice,
    );
  }, []);

  const showError = useCallback((message: string) => {
    setNotice({
      message,
      canReset: false,
      isDismissible: true,
    });
  }, []);

  const resetStorage = useCallback(() => {
    const result = clearPersistedState();
    if (!result.ok) {
      logger.error('Board storage could not be reset.', {
        error: result.error,
      });
      setNotice({
        message: 'Saved board data could not be cleared. Please try again.',
        canReset: true,
        isDismissible: false,
      });
      return;
    }

    const emptyState = createEmptyState();
    lastPersistedStateRef.current = emptyState;
    dispatch({ type: 'REPLACE_STATE', state: emptyState });
    setMode('writable');
    setNotice(null);
  }, []);

  const replaceState = useCallback((nextState: PersistedState) => {
    dispatch({ type: 'REPLACE_STATE', state: nextState });
    // The user chose to replace everything, which includes saved data that
    // could not be opened. Resume writing so the replacement is saved and a
    // later "Start fresh" cannot wipe it.
    setMode((currentMode) =>
      currentMode === 'awaiting-reset' ? 'writable' : currentMode,
    );
  }, []);

  return {
    state,
    dispatch,
    notice,
    dismissNotice,
    showError,
    resetStorage,
    replaceState,
  };
}
