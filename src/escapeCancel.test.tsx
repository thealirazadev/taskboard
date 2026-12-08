import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { App } from './App';
import { BOARD_STORAGE_KEY } from './storage/constants';
import { removeStorage } from './storage/localStorageDriver';
import { persistState } from './storage/persistence';
import type { PersistedState } from './types/board';

vi.mock('./lib/logger', () => ({
  logger: { warn: vi.fn(), error: vi.fn() },
}));

function createSavedState(): PersistedState {
  return {
    version: 1,
    boardOrder: ['board-personal'],
    activeBoardId: 'board-personal',
    boards: {
      'board-personal': {
        id: 'board-personal',
        title: 'Personal tasks',
        columnOrder: ['column-todo'],
        columns: {
          'column-todo': { id: 'column-todo', title: 'To Do', cardIds: [] },
        },
        cards: {},
        createdAt: 1,
        updatedAt: 1,
      },
    },
  };
}

beforeEach(() => {
  removeStorage(BOARD_STORAGE_KEY);
  persistState(createSavedState());
});

afterEach(() => {
  cleanup();
  removeStorage(BOARD_STORAGE_KEY);
});

describe('Escape cancels inline forms', () => {
  it('closes the add card form without adding and refocuses its button', async () => {
    const user = userEvent.setup();
    render(<App />);
    const column = screen.getByRole('region', { name: 'To Do' });

    await user.click(within(column).getByRole('button', { name: 'Add card' }));
    await user.type(
      within(column).getByRole('textbox', { name: 'Card title for To Do' }),
      'Draft card',
    );
    await user.keyboard('{Escape}');

    expect(
      within(column).queryByRole('textbox', { name: 'Card title for To Do' }),
    ).not.toBeInTheDocument();
    expect(within(column).getByText('0 cards')).toBeInTheDocument();
    expect(
      within(column).getByRole('button', { name: 'Add card' }),
    ).toHaveFocus();

    // The discarded draft does not come back when the form reopens.
    await user.click(within(column).getByRole('button', { name: 'Add card' }));
    expect(
      within(column).getByRole('textbox', { name: 'Card title for To Do' }),
    ).toHaveValue('');
  });

  it('cancels a column rename and returns focus to the heading', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(
      screen.getByRole('button', { name: 'Rename column To Do' }),
    );
    const nameInput = screen.getByRole('textbox', { name: 'Column name' });
    await user.clear(nameInput);
    await user.type(nameInput, 'Backlog');
    await user.keyboard('{Escape}');

    expect(
      screen.queryByRole('textbox', { name: 'Column name' }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'To Do' })).toHaveFocus();
    expect(
      screen.queryByRole('heading', { name: 'Backlog' }),
    ).not.toBeInTheDocument();
  });

  it('closes the add column form without adding and refocuses its button', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('button', { name: 'Add column' }));
    await user.type(
      screen.getByRole('textbox', { name: 'Column name' }),
      'Backlog',
    );
    await user.keyboard('{Escape}');

    expect(
      screen.queryByRole('textbox', { name: 'Column name' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('heading', { name: 'Backlog' }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add column' })).toHaveFocus();
  });

  it('closes the new board form without creating and refocuses its button', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('button', { name: 'New board' }));
    await user.type(
      screen.getByRole('textbox', { name: 'Board name' }),
      'Work',
    );
    // Escape works from anywhere in the form, not only the text box.
    await user.tab();
    expect(screen.getByRole('button', { name: 'Create board' })).toHaveFocus();
    await user.keyboard('{Escape}');

    expect(
      screen.queryByRole('textbox', { name: 'Board name' }),
    ).not.toBeInTheDocument();
    expect(
      screen.getAllByRole('option').map((option) => option.textContent),
    ).toEqual(['Personal tasks']);
    expect(screen.getByRole('button', { name: 'New board' })).toHaveFocus();
  });
});
