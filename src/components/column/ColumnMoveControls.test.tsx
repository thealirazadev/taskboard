import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { App } from '../../App';
import { BOARD_STORAGE_KEY } from '../../storage/constants';
import { removeStorage } from '../../storage/localStorageDriver';
import { loadPersistedState, persistState } from '../../storage/persistence';
import type { PersistedState } from '../../types/board';

vi.mock('../../lib/logger', () => ({
  logger: { warn: vi.fn(), error: vi.fn() },
}));

function createSavedState(columnTitles: string[]): PersistedState {
  const ids = columnTitles.map((_, index) => `column-${index}`);
  return {
    version: 1,
    boardOrder: ['board'],
    activeBoardId: 'board',
    boards: {
      board: {
        id: 'board',
        title: 'Work',
        columnOrder: ids,
        columns: Object.fromEntries(
          ids.map((id, index) => [
            id,
            { id, title: columnTitles[index] ?? id, cardIds: [] },
          ]),
        ),
        cards: {},
        createdAt: 1,
        updatedAt: 1,
      },
    },
  };
}

function columnHeadings(): string[] {
  return screen
    .getAllByRole('heading', { level: 3 })
    .map((heading) => heading.textContent ?? '');
}

beforeEach(() => {
  removeStorage(BOARD_STORAGE_KEY);
});

afterEach(() => {
  removeStorage(BOARD_STORAGE_KEY);
});

describe('column reordering', () => {
  it('moves a column with the keyboard, announces it and saves the order', async () => {
    const user = userEvent.setup();
    persistState(createSavedState(['To Do', 'In Progress', 'Done']));
    render(<App />);

    const moveRight = screen.getByRole('button', {
      name: 'Move column To Do right',
    });
    moveRight.focus();
    await user.keyboard('{Enter}');

    expect(columnHeadings()).toEqual(['In Progress', 'To Do', 'Done']);
    expect(
      screen.getByText('Moved column "To Do" to position 2 of 3.'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Move column To Do right' }),
    ).toHaveFocus();

    const saved = loadPersistedState();
    expect(saved.ok && saved.value?.boards.board?.columnOrder).toEqual([
      'column-1',
      'column-0',
      'column-2',
    ]);
  });

  it('disables the edge buttons and keeps focus when a column reaches an edge', async () => {
    const user = userEvent.setup();
    persistState(createSavedState(['To Do', 'In Progress', 'Done']));
    render(<App />);

    expect(
      screen.getByRole('button', { name: 'Move column To Do left' }),
    ).toBeDisabled();
    expect(
      screen.getByRole('button', { name: 'Move column Done right' }),
    ).toBeDisabled();

    await user.click(
      screen.getByRole('button', { name: 'Move column In Progress left' }),
    );

    expect(columnHeadings()).toEqual(['In Progress', 'To Do', 'Done']);
    expect(
      screen.getByRole('button', { name: 'Move column In Progress left' }),
    ).toBeDisabled();
    expect(
      screen.getByRole('button', { name: 'Move column In Progress right' }),
    ).toHaveFocus();
  });

  it('hides the move buttons when a board has a single column', () => {
    persistState(createSavedState(['Only']));
    render(<App />);

    expect(
      screen.queryByRole('button', { name: /Move column Only/ }),
    ).toBeNull();
  });
});
