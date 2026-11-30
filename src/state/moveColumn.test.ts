import { describe, expect, it } from 'vitest';

import type { PersistedState } from '../types/board';
import { boardReducer } from './boardReducer';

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
          todo: { id: 'todo', title: 'To Do', cardIds: ['a'] },
          doing: { id: 'doing', title: 'Doing', cardIds: [] },
          done: { id: 'done', title: 'Done', cardIds: [] },
        },
        cards: {
          a: {
            id: 'a',
            title: 'A',
            description: '',
            createdAt: 1,
            updatedAt: 1,
          },
        },
        createdAt: 1,
        updatedAt: 1,
      },
    },
  };
}

function move(state: PersistedState, columnId: string, toIndex: number) {
  return boardReducer(state, {
    type: 'MOVE_COLUMN',
    boardId: 'board',
    columnId,
    toIndex,
    updatedAt: 7,
  });
}

describe('MOVE_COLUMN', () => {
  it('moves a column right and left without mutating the previous state', () => {
    const state = createState();

    const right = move(state, 'todo', 1);
    expect(right.boards.board!.columnOrder).toEqual(['doing', 'todo', 'done']);
    expect(right.boards.board!.updatedAt).toBe(7);
    expect(right.boards.board!.columns).toBe(state.boards.board!.columns);
    expect(state.boards.board!.columnOrder).toEqual(['todo', 'doing', 'done']);

    const left = move(right, 'done', 0);
    expect(left.boards.board!.columnOrder).toEqual(['done', 'doing', 'todo']);
  });

  it('clamps an out-of-range index to the ends of the board', () => {
    expect(move(createState(), 'todo', 99).boards.board!.columnOrder).toEqual([
      'doing',
      'done',
      'todo',
    ]);
    expect(move(createState(), 'done', -5).boards.board!.columnOrder).toEqual([
      'done',
      'todo',
      'doing',
    ]);
  });

  it('returns the same state for no-op or invalid moves', () => {
    const state = createState();

    expect(move(state, 'todo', 0)).toBe(state);
    expect(move(state, 'missing', 1)).toBe(state);
    expect(move(state, 'todo', Number.NaN)).toBe(state);
    expect(move(state, 'todo', 1.5)).toBe(state);
    expect(
      boardReducer(state, {
        type: 'MOVE_COLUMN',
        boardId: 'missing',
        columnId: 'todo',
        toIndex: 1,
        updatedAt: 7,
      }),
    ).toBe(state);
  });
});
