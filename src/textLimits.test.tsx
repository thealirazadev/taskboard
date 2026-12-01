import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { App } from './App';
import { MAX_DESCRIPTION_LENGTH, MAX_TITLE_LENGTH } from './lib/validation';
import { BOARD_STORAGE_KEY } from './storage/constants';
import { readStorage, removeStorage } from './storage/localStorageDriver';
import { persistState } from './storage/persistence';
import type { PersistedState } from './types/board';

vi.mock('./lib/logger', () => ({
  logger: { warn: vi.fn(), error: vi.fn() },
}));

function createSavedStateWithCard(): PersistedState {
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
          'column-todo': {
            id: 'column-todo',
            title: 'To Do',
            cardIds: ['card-task'],
          },
        },
        cards: {
          'card-task': {
            id: 'card-task',
            title: 'Initial task',
            description: 'Initial details',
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

beforeEach(() => {
  removeStorage(BOARD_STORAGE_KEY);
});

afterEach(() => {
  vi.restoreAllMocks();
  removeStorage(BOARD_STORAGE_KEY);
});

describe('text limits', () => {
  it('blocks saving an over-long description and explains why', async () => {
    const user = userEvent.setup();
    persistState(createSavedStateWithCard());
    render(<App />);

    await user.click(
      screen.getByRole('button', { name: 'Edit card Initial task' }),
    );
    const descriptionInput = screen.getByRole('textbox', {
      name: 'Description',
    });
    expect(descriptionInput).toHaveAccessibleDescription(
      `15 / ${MAX_DESCRIPTION_LENGTH.toLocaleString('en-US')} characters`,
    );

    // A paste is a single change event, so set the value directly.
    fireEvent.change(descriptionInput, {
      target: { value: 'x'.repeat(MAX_DESCRIPTION_LENGTH + 1) },
    });
    expect(descriptionInput).toHaveAttribute('aria-invalid', 'true');
    expect(descriptionInput).toHaveAccessibleDescription(
      'Keep the description to 10,000 characters or fewer.',
    );

    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(descriptionInput).toHaveFocus();
    expect(readStorage(BOARD_STORAGE_KEY)).toEqual({
      ok: true,
      value: expect.stringContaining('Initial details'),
    });
  });

  it('rejects an over-long card title in the add form', async () => {
    const user = userEvent.setup();
    persistState(createSavedStateWithCard());
    render(<App />);

    const column = screen.getByRole('region', { name: /to do/i });
    await user.click(within(column).getByRole('button', { name: 'Add card' }));
    const titleInput = within(column).getByRole('textbox', {
      name: 'Card title for To Do',
    });
    fireEvent.change(titleInput, {
      target: { value: 'y'.repeat(MAX_TITLE_LENGTH + 1) },
    });
    await user.click(within(column).getByRole('button', { name: 'Add card' }));

    expect(titleInput).toHaveAccessibleDescription(
      'Keep the title to 200 characters or fewer.',
    );
    expect(within(column).getAllByRole('heading', { level: 3 })).toHaveLength(
      1,
    );
  });

  it('rejects an import whose text exceeds the limits', async () => {
    const user = userEvent.setup();
    persistState(createSavedStateWithCard());
    render(<App />);

    const imported = createSavedStateWithCard();
    imported.boards['board-personal']!.title = 'Imported board';
    imported.boards['board-personal']!.cards['card-task']!.description =
      'z'.repeat(MAX_DESCRIPTION_LENGTH + 1);
    const file = new File([JSON.stringify(imported)], 'export.json', {
      type: 'application/json',
    });

    await user.upload(screen.getByLabelText('Import data'), file);

    expect(
      await screen.findByText(
        'A card description is longer than 10,000 characters. Shorten it and try again. Existing data was not changed.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Personal tasks' }),
    ).toBeInTheDocument();
  });

  it('still opens saved data that predates the limits', () => {
    const saved = createSavedStateWithCard();
    saved.boards['board-personal']!.cards['card-task']!.title = 'w'.repeat(
      MAX_TITLE_LENGTH + 50,
    );
    persistState(saved);
    render(<App />);

    expect(
      screen.getByRole('heading', { name: 'Personal tasks' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /start fresh/i }),
    ).not.toBeInTheDocument();
  });

  it('tells the user what to do when a save hits the storage quota', async () => {
    const user = userEvent.setup();
    persistState(createSavedStateWithCard());
    render(<App />);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });

    await user.click(
      screen.getByRole('button', { name: 'Edit card Initial task' }),
    );
    const titleInput = screen.getByRole('textbox', { name: 'Title' });
    await user.clear(titleInput);
    await user.type(titleInput, 'Renamed task');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(
      await screen.findByText(/browser storage is full/i),
    ).toHaveTextContent(
      'Browser storage is full, so recent changes are not being saved. Export your data, then shorten long descriptions or delete cards you no longer need.',
    );
    expect(
      screen.getByRole('heading', { name: 'Renamed task' }),
    ).toBeInTheDocument();
  });
});
