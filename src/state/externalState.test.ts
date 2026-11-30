import { describe, expect, it } from 'vitest';

import type { Board, PersistedState } from '../types/board';
import { createEmptyState } from './boardReducer';
import { adoptExternalState } from './externalState';

function board(id: string): Board {
  return {
    id,
    title: id,
    columnOrder: [],
    columns: {},
    cards: {},
    createdAt: 1,
    updatedAt: 1,
  };
}

function stateWith(
  ids: string[],
  activeBoardId: string | null,
): PersistedState {
  return {
    ...createEmptyState(),
    boards: Object.fromEntries(ids.map((id) => [id, board(id)])),
    boardOrder: ids,
    activeBoardId,
  };
}

describe('adoptExternalState', () => {
  it('keeps the board this tab is showing when it still exists', () => {
    const current = stateWith(['a', 'b'], 'b');
    const incoming = stateWith(['a', 'b', 'c'], 'c');

    const result = adoptExternalState(current, incoming);

    expect(result.activeBoardId).toBe('b');
    expect(result.boardOrder).toEqual(['a', 'b', 'c']);
    expect(incoming.activeBoardId).toBe('c');
  });

  it('returns the incoming state unchanged when the selection agrees', () => {
    const incoming = stateWith(['a'], 'a');
    expect(adoptExternalState(stateWith(['a'], 'a'), incoming)).toBe(incoming);
  });

  it('follows the incoming selection when this tab had none', () => {
    const incoming = stateWith(['a'], 'a');
    expect(adoptExternalState(createEmptyState(), incoming)).toBe(incoming);
  });

  it('follows the incoming selection when the shown board is gone', () => {
    const incoming = stateWith(['a'], 'a');
    expect(adoptExternalState(stateWith(['a', 'b'], 'b'), incoming)).toBe(
      incoming,
    );
  });

  it('does not treat inherited names as saved boards', () => {
    const incoming = stateWith(['a'], 'a');
    expect(
      adoptExternalState(stateWith(['toString'], 'toString'), incoming),
    ).toBe(incoming);
  });
});
