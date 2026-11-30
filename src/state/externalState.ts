import type { PersistedState } from '../types/board';

/**
 * Takes board data written by another tab and keeps this tab's own board
 * selection when that board still exists, so editing in one tab does not
 * flip which board another tab is showing.
 */
export function adoptExternalState(
  current: PersistedState,
  incoming: PersistedState,
): PersistedState {
  const activeBoardId = current.activeBoardId;
  if (
    activeBoardId === null ||
    activeBoardId === incoming.activeBoardId ||
    !Object.prototype.hasOwnProperty.call(incoming.boards, activeBoardId)
  ) {
    return incoming;
  }

  return { ...incoming, activeBoardId };
}
