import { describe, expect, it } from 'vitest';

import type { PersistedState } from '../types/board';
import { boardReducer } from './boardReducer';
import {
  captureCard,
  captureColumn,
  describeDeletedItem,
  restoreAction,
} from './undo';

function card(id: string, title = id) {
  return { id, title, description: '', createdAt: 1, updatedAt: 1 };
}

function createState(): PersistedState {
  return {
    version: 1,
    boardOrder: ['board'],
    activeBoardId: 'board',
    boards: {
      board: {
        id: 'board',
        title: 'Board',
        columnOrder: ['todo', 'doing', 'done'],
        columns: {
          todo: { id: 'todo', title: 'To Do', cardIds: ['a', 'b', 'c'] },
          doing: { id: 'doing', title: 'Doing', cardIds: ['d'] },
          done: { id: 'done', title: 'Done', cardIds: [] },
        },
        cards: {
          a: card('a'),
          b: card('b', 'Middle card'),
          c: card('c'),
          d: card('d'),
        },
        createdAt: 1,
        updatedAt: 1,
      },
    },
  };
}

describe('undoing deletions', () => {
  it('restores a deleted card at its original position', () => {
    const before = createState();
    const snapshot = captureCard(before, 'board', 'b');
    expect(snapshot).not.toBeNull();

    const deleted = boardReducer(before, {
      type: 'DELETE_CARD',
      boardId: 'board',
      cardId: 'b',
      updatedAt: 5,
    });
    const restored = boardReducer(deleted, restoreAction(snapshot!, 9));

    const board = restored.boards.board!;
    expect(board.columns.todo!.cardIds).toEqual(['a', 'b', 'c']);
    expect(board.cards.b).toEqual(before.boards.board!.cards.b);
    expect(board.updatedAt).toBe(9);
  });

  it('appends a restored card when its column has since shrunk', () => {
    const state = createState();
    const snapshot = captureCard(state, 'board', 'c');
    let next = boardReducer(state, {
      type: 'DELETE_CARD',
      boardId: 'board',
      cardId: 'c',
      updatedAt: 2,
    });
    next = boardReducer(next, {
      type: 'DELETE_CARD',
      boardId: 'board',
      cardId: 'a',
      updatedAt: 3,
    });

    next = boardReducer(next, restoreAction(snapshot!, 4));

    expect(next.boards.board!.columns.todo!.cardIds).toEqual(['b', 'c']);
  });

  it('refuses to restore a card whose column was deleted', () => {
    const state = createState();
    const snapshot = captureCard(state, 'board', 'd');
    const withoutColumn = boardReducer(state, {
      type: 'DELETE_COLUMN',
      boardId: 'board',
      columnId: 'doing',
      updatedAt: 2,
    });

    expect(boardReducer(withoutColumn, restoreAction(snapshot!, 3))).toBe(
      withoutColumn,
    );
  });

  it('refuses to restore a card that already exists', () => {
    const state = createState();
    const snapshot = captureCard(state, 'board', 'a');

    expect(boardReducer(state, restoreAction(snapshot!, 3))).toBe(state);
  });

  it('restores a deleted column with its cards in order and position', () => {
    const before = createState();
    const snapshot = captureColumn(before, 'board', 'todo');
    const deleted = boardReducer(before, {
      type: 'DELETE_COLUMN',
      boardId: 'board',
      columnId: 'todo',
      updatedAt: 2,
    });
    expect(deleted.boards.board!.cards.a).toBeUndefined();

    const restored = boardReducer(deleted, restoreAction(snapshot!, 3));

    expect(restored.boards.board!.columnOrder).toEqual([
      'todo',
      'doing',
      'done',
    ]);
    expect(restored.boards.board!.columns).toEqual(
      before.boards.board!.columns,
    );
    expect(restored.boards.board!.cards).toEqual(before.boards.board!.cards);
  });

  it('refuses a column restore that would duplicate or orphan cards', () => {
    const state = createState();
    const column = state.boards.board!.columns.done!;
    const base = {
      type: 'RESTORE_COLUMN' as const,
      boardId: 'board',
      index: 0,
      updatedAt: 2,
    };

    // Column id already present.
    expect(boardReducer(state, { ...base, column, cards: [] })).toBe(state);
    // Card already on the board.
    expect(
      boardReducer(state, {
        ...base,
        column: { id: 'new', title: 'New', cardIds: ['a'] },
        cards: [card('a')],
      }),
    ).toBe(state);
    // Listed card without its data.
    expect(
      boardReducer(state, {
        ...base,
        column: { id: 'new', title: 'New', cardIds: ['x'] },
        cards: [],
      }),
    ).toBe(state);
    // Card data that the column does not list.
    expect(
      boardReducer(state, {
        ...base,
        column: { id: 'new', title: 'New', cardIds: [] },
        cards: [card('x')],
      }),
    ).toBe(state);
  });

  it('returns null when there is nothing to capture', () => {
    const state = createState();
    expect(captureCard(state, 'board', 'missing')).toBeNull();
    expect(captureColumn(state, 'board', 'missing')).toBeNull();
    expect(captureCard(state, 'missing', 'a')).toBeNull();
  });

  it('describes what was deleted', () => {
    const state = createState();
    expect(describeDeletedItem(captureCard(state, 'board', 'b')!)).toBe(
      'Deleted card "Middle card".',
    );
    expect(describeDeletedItem(captureColumn(state, 'board', 'todo')!)).toBe(
      'Deleted column "To Do" and its 3 cards.',
    );
    expect(describeDeletedItem(captureColumn(state, 'board', 'doing')!)).toBe(
      'Deleted column "Doing" and its 1 card.',
    );
    expect(describeDeletedItem(captureColumn(state, 'board', 'done')!)).toBe(
      'Deleted column "Done".',
    );
  });
});
