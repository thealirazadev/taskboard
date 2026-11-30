import type { Card, Column, PersistedState } from '../types/board';
import type { BoardAction } from './boardActions';
import { selectCardLocation } from './selectors';

/** Everything needed to put a deleted card or column back where it was. */
export type DeletedItem =
  | {
      kind: 'card';
      boardId: string;
      columnId: string;
      index: number;
      card: Card;
    }
  | {
      kind: 'column';
      boardId: string;
      index: number;
      column: Column;
      cards: Card[];
    };

/** Snapshots a card before it is deleted. Returns null if it does not exist. */
export function captureCard(
  state: PersistedState,
  boardId: string,
  cardId: string,
): DeletedItem | null {
  const location = selectCardLocation(state, boardId, cardId);
  const card = state.boards[boardId]?.cards[cardId];
  if (!location || !card) {
    return null;
  }

  return {
    kind: 'card',
    boardId,
    columnId: location.columnId,
    index: location.index,
    card,
  };
}

/** Snapshots a column and its cards before it is deleted. */
export function captureColumn(
  state: PersistedState,
  boardId: string,
  columnId: string,
): DeletedItem | null {
  const board = state.boards[boardId];
  const column = board?.columns[columnId];
  const index = board?.columnOrder.indexOf(columnId) ?? -1;
  if (!board || !column || index === -1) {
    return null;
  }

  const cards = column.cardIds.flatMap((cardId) => {
    const card = board.cards[cardId];
    return card ? [card] : [];
  });

  return { kind: 'column', boardId, index, column, cards };
}

export function restoreAction(
  item: DeletedItem,
  updatedAt: number,
): BoardAction {
  if (item.kind === 'card') {
    return {
      type: 'RESTORE_CARD',
      boardId: item.boardId,
      columnId: item.columnId,
      index: item.index,
      card: item.card,
      updatedAt,
    };
  }

  return {
    type: 'RESTORE_COLUMN',
    boardId: item.boardId,
    index: item.index,
    column: item.column,
    cards: item.cards,
    updatedAt,
  };
}

export function describeDeletedItem(item: DeletedItem): string {
  if (item.kind === 'card') {
    return `Deleted card "${item.card.title}".`;
  }

  const count = item.cards.length;
  const cardNote =
    count === 0
      ? ''
      : count === 1
        ? ' and its 1 card'
        : ` and its ${count} cards`;
  return `Deleted column "${item.column.title}"${cardNote}.`;
}

/** The column heading to focus once the item is back on the board. */
export function restoredHeadingId(item: DeletedItem): string {
  return item.kind === 'card'
    ? `column-${item.columnId}-heading`
    : `column-${item.column.id}-heading`;
}
