import { useContext } from 'react';

import { UndoContext } from '../state/UndoContext';
import type { UndoContextValue } from '../state/UndoContext';

export function useUndo(): UndoContextValue {
  const context = useContext(UndoContext);
  if (!context) {
    throw new Error('useUndo must be used inside UndoProvider.');
  }

  return context;
}
