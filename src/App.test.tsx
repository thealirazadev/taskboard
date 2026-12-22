import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { App } from './App';
import { BOARD_STORAGE_KEY, THEME_STORAGE_KEY } from './storage/constants';
import {
  readStorage,
  removeStorage,
  writeStorage,
} from './storage/localStorageDriver';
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
        columnOrder: ['column-todo', 'column-progress', 'column-done'],
        columns: {
          'column-todo': {
            id: 'column-todo',
            title: 'To Do',
            cardIds: [],
          },
          'column-progress': {
            id: 'column-progress',
            title: 'In Progress',
            cardIds: [],
          },
          'column-done': {
            id: 'column-done',
            title: 'Done',
            cardIds: [],
          },
        },
        cards: {},
        createdAt: 1,
        updatedAt: 1,
      },
    },
  };
}

function createSavedStateWithCard(): PersistedState {
  const state = createSavedState();
  const board = state.boards['board-personal']!;
  board.columns['column-todo']!.cardIds = ['card-task'];
  board.cards['card-task'] = {
    id: 'card-task',
    title: 'Initial task',
    description: 'Initial details',
    createdAt: 1,
    updatedAt: 1,
  };
  return state;
}

beforeEach(() => {
  removeStorage(BOARD_STORAGE_KEY);
  removeStorage(THEME_STORAGE_KEY);
  document.documentElement.classList.remove('light', 'dark');
});

afterEach(() => {
  removeStorage(BOARD_STORAGE_KEY);
  removeStorage(THEME_STORAGE_KEY);
  document.documentElement.classList.remove('light', 'dark');
});

describe('App', () => {
  it('renders the application heading and first-run empty state', () => {
    render(<App />);

    expect(
      screen.getByRole('heading', { name: 'taskboard' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'No boards yet' }),
    ).toBeInTheDocument();
  });

  it('loads a validated board from storage', () => {
    persistState(createSavedState());

    render(<App />);

    expect(
      screen.getByRole('heading', { name: 'Personal tasks' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'To Do' })).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'In Progress' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Done' })).toBeInTheDocument();
  });

  it('adds a card with a validated title', async () => {
    const user = userEvent.setup();
    persistState(createSavedState());
    render(<App />);
    const todoColumn = screen.getByRole('region', { name: 'To Do' });

    await user.click(
      within(todoColumn).getByRole('button', { name: 'Add card' }),
    );
    await user.type(
      within(todoColumn).getByRole('textbox', {
        name: 'Card title for To Do',
      }),
      'Plan the week',
    );
    await user.click(
      within(todoColumn).getByRole('button', { name: 'Add card' }),
    );

    expect(
      within(todoColumn).getByRole('heading', { name: 'Plan the week' }),
    ).toBeInTheDocument();
  });

  it('renders a card title containing markup as literal text', async () => {
    const user = userEvent.setup();
    persistState(createSavedState());
    render(<App />);
    const todoColumn = screen.getByRole('region', { name: 'To Do' });
    const maliciousTitle = '<script>window.__xss = true;</script>';

    await user.click(
      within(todoColumn).getByRole('button', { name: 'Add card' }),
    );
    await user.type(
      within(todoColumn).getByRole('textbox', {
        name: 'Card title for To Do',
      }),
      maliciousTitle,
    );
    await user.click(
      within(todoColumn).getByRole('button', { name: 'Add card' }),
    );

    expect(
      within(todoColumn).getByRole('heading', { name: maliciousTitle }),
    ).toBeInTheDocument();
    expect(todoColumn.querySelector('script')).not.toBeInTheDocument();
    expect((window as { __xss?: boolean }).__xss).toBeUndefined();
  });

  it('blocks a whitespace-only card title with an inline error', async () => {
    const user = userEvent.setup();
    persistState(createSavedState());
    render(<App />);
    const todoColumn = screen.getByRole('region', { name: 'To Do' });

    await user.click(
      within(todoColumn).getByRole('button', { name: 'Add card' }),
    );
    await user.type(
      within(todoColumn).getByRole('textbox', {
        name: 'Card title for To Do',
      }),
      '   ',
    );
    await user.click(
      within(todoColumn).getByRole('button', { name: 'Add card' }),
    );

    expect(within(todoColumn).getByText('Enter a title.')).toBeInTheDocument();
    expect(within(todoColumn).getByRole('textbox')).toHaveAttribute(
      'aria-invalid',
      'true',
    );
  });

  it('edits a card title and description in an accessible dialog', async () => {
    const user = userEvent.setup();
    persistState(createSavedStateWithCard());
    render(<App />);

    await user.click(
      screen.getByRole('button', { name: 'Edit card Initial task' }),
    );
    expect(
      screen.getByRole('dialog', { name: 'Edit Initial task' }),
    ).toBeInTheDocument();
    const titleInput = screen.getByRole('textbox', { name: 'Title' });
    const descriptionInput = screen.getByRole('textbox', {
      name: 'Description',
    });
    expect(titleInput).toHaveFocus();

    await user.clear(titleInput);
    await user.type(titleInput, 'Updated task');
    await user.clear(descriptionInput);
    await user.type(descriptionInput, 'Updated details');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(
      screen.getByRole('heading', { name: 'Updated task' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Updated details')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Edit card Updated task' }),
    ).toHaveFocus();
  });

  it('traps focus and restores it when card editing is cancelled', async () => {
    const user = userEvent.setup();
    persistState(createSavedStateWithCard());
    render(<App />);
    const editButton = screen.getByRole('button', {
      name: 'Edit card Initial task',
    });

    await user.click(editButton);
    await user.keyboard('{Shift>}{Tab}{/Shift}');
    expect(screen.getByRole('button', { name: 'Save changes' })).toHaveFocus();
    await user.keyboard('{Escape}');

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(editButton).toHaveFocus();
  });

  it('deletes a card after confirmation and moves focus to the column', async () => {
    const user = userEvent.setup();
    persistState(createSavedStateWithCard());
    render(<App />);

    await user.click(
      screen.getByRole('button', { name: 'Delete card Initial task' }),
    );
    expect(
      screen.getByRole('alertdialog', { name: 'Delete "Initial task"?' }),
    ).toHaveAccessibleDescription(
      'This removes the card. You can undo this right after.',
    );
    await user.click(screen.getByRole('button', { name: 'Delete card' }));

    expect(
      screen.queryByRole('heading', { name: 'Initial task' }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'To Do' })).toHaveFocus();
  });

  it('keeps a card when its deletion is cancelled', async () => {
    const user = userEvent.setup();
    persistState(createSavedStateWithCard());
    render(<App />);
    const deleteButton = screen.getByRole('button', {
      name: 'Delete card Initial task',
    });

    await user.click(deleteButton);
    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(
      screen.getByRole('heading', { name: 'Initial task' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(deleteButton).toHaveFocus();
  });

  it('renames a column and returns focus to its heading', async () => {
    const user = userEvent.setup();
    persistState(createSavedState());
    render(<App />);

    await user.click(
      screen.getByRole('button', { name: 'Rename column To Do' }),
    );
    const nameInput = screen.getByRole('textbox', { name: 'Column name' });
    await user.clear(nameInput);
    await user.type(nameInput, 'Backlog');
    await user.click(screen.getByRole('button', { name: 'Save name' }));

    expect(screen.getByRole('heading', { name: 'Backlog' })).toHaveFocus();
    expect(
      screen.queryByRole('heading', { name: 'To Do' }),
    ).not.toBeInTheDocument();
  });

  it('blocks a whitespace-only column rename with an inline error', async () => {
    const user = userEvent.setup();
    persistState(createSavedState());
    render(<App />);

    await user.click(
      screen.getByRole('button', { name: 'Rename column To Do' }),
    );
    const nameInput = screen.getByRole('textbox', { name: 'Column name' });
    await user.clear(nameInput);
    await user.type(nameInput, '   ');
    await user.click(screen.getByRole('button', { name: 'Save name' }));

    expect(screen.getByText('Enter a title.')).toBeInTheDocument();
    expect(nameInput).toHaveAttribute('aria-invalid', 'true');
  });

  it('cancels a column rename without saving changes', async () => {
    const user = userEvent.setup();
    persistState(createSavedState());
    render(<App />);

    await user.click(
      screen.getByRole('button', { name: 'Rename column To Do' }),
    );
    const nameInput = screen.getByRole('textbox', { name: 'Column name' });
    await user.clear(nameInput);
    await user.type(nameInput, 'Backlog');
    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(screen.getByRole('heading', { name: 'To Do' })).toHaveFocus();
  });

  it('adds a new column to the board', async () => {
    const user = userEvent.setup();
    persistState(createSavedState());
    render(<App />);

    await user.click(screen.getByRole('button', { name: 'Add column' }));
    await user.type(
      screen.getByRole('textbox', { name: 'Column name' }),
      'Backlog',
    );
    await user.click(screen.getByRole('button', { name: 'Add column' }));

    expect(
      screen.getByRole('heading', { name: 'Backlog' }),
    ).toBeInTheDocument();
    expect(
      within(screen.getByRole('region', { name: 'Backlog' })).getByText(
        '0 cards',
      ),
    ).toBeInTheDocument();
  });

  it('blocks a whitespace-only column name when adding a column', async () => {
    const user = userEvent.setup();
    persistState(createSavedState());
    render(<App />);

    await user.click(screen.getByRole('button', { name: 'Add column' }));
    await user.type(
      screen.getByRole('textbox', { name: 'Column name' }),
      '   ',
    );
    await user.keyboard('{Enter}');

    expect(screen.getByText('Enter a title.')).toBeInTheDocument();
  });

  it('deletes an empty column after confirmation', async () => {
    const user = userEvent.setup();
    persistState(createSavedState());
    render(<App />);

    await user.click(
      screen.getByRole('button', { name: 'Delete column Done' }),
    );
    expect(
      screen.getByRole('alertdialog', { name: 'Delete "Done" column?' }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Delete column' }));

    expect(
      screen.queryByRole('heading', { name: 'Done' }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Personal tasks' }),
    ).toHaveFocus();
  });

  it('deletes a non-empty column and its cards together', async () => {
    const user = userEvent.setup();
    persistState(createSavedStateWithCard());
    render(<App />);

    await user.click(
      screen.getByRole('button', { name: 'Delete column To Do' }),
    );
    expect(
      screen.getByText(/this also deletes its 1 card/i),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Delete column' }));

    expect(
      screen.queryByRole('heading', { name: 'To Do' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('heading', { name: 'Initial task' }),
    ).not.toBeInTheDocument();
  });

  it('keeps a column when its deletion is cancelled', async () => {
    const user = userEvent.setup();
    persistState(createSavedState());
    render(<App />);
    const deleteButton = screen.getByRole('button', {
      name: 'Delete column Done',
    });

    await user.click(deleteButton);
    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(screen.getByRole('heading', { name: 'Done' })).toBeInTheDocument();
    expect(deleteButton).toHaveFocus();
  });

  it('keeps corrupt data until the user starts fresh', async () => {
    const user = userEvent.setup();
    writeStorage(BOARD_STORAGE_KEY, '{broken');

    render(<App />);

    expect(
      screen.getByText(/saved board data could not be opened/i),
    ).toBeInTheDocument();
    expect(readStorage(BOARD_STORAGE_KEY)).toEqual({
      ok: true,
      value: '{broken',
    });

    await user.click(screen.getByRole('button', { name: 'Start fresh' }));

    expect(
      screen.queryByText(/saved board data could not be opened/i),
    ).not.toBeInTheDocument();
    expect(readStorage(BOARD_STORAGE_KEY)).toEqual({ ok: true, value: null });
  });

  it('saves an import that replaces saved data which could not be opened', async () => {
    const user = userEvent.setup();
    writeStorage(BOARD_STORAGE_KEY, '{broken');
    const { unmount } = render(<App />);

    const imported = createSavedStateWithCard();
    imported.boards['board-personal']!.title = 'Recovered board';
    const file = new File([JSON.stringify(imported)], 'backup.json', {
      type: 'application/json',
    });

    await user.upload(screen.getByLabelText('Import data'), file);
    await user.click(
      await screen.findByRole('button', { name: 'Replace data' }),
    );

    expect(
      await screen.findByRole('heading', { name: 'Recovered board' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/saved board data could not be opened/i),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Start fresh' })).toBeNull();
    expect(readStorage(BOARD_STORAGE_KEY)).toEqual({
      ok: true,
      value: JSON.stringify(imported),
    });

    unmount();
    render(<App />);
    expect(
      screen.getByRole('heading', { name: 'Recovered board' }),
    ).toBeInTheDocument();
  });

  it('keeps unreadable saved data when an import is cancelled', async () => {
    const user = userEvent.setup();
    writeStorage(BOARD_STORAGE_KEY, '{broken');
    render(<App />);

    const file = new File(
      [JSON.stringify(createSavedStateWithCard())],
      'backup.json',
      { type: 'application/json' },
    );
    await user.upload(screen.getByLabelText('Import data'), file);
    await user.click(await screen.findByRole('button', { name: 'Cancel' }));

    expect(
      screen.getByText(/saved board data could not be opened/i),
    ).toBeInTheDocument();
    expect(readStorage(BOARD_STORAGE_KEY)).toEqual({
      ok: true,
      value: '{broken',
    });
  });

  it('creates a second board without affecting the first board data', async () => {
    const user = userEvent.setup();
    persistState(createSavedStateWithCard());
    render(<App />);

    await user.click(screen.getByRole('button', { name: 'New board' }));
    await user.type(
      screen.getByRole('textbox', { name: 'Board name' }),
      'Work',
    );
    await user.click(screen.getByRole('button', { name: 'Create board' }));

    expect(screen.getByRole('heading', { name: 'Work' })).toBeInTheDocument();
    // A new board starts with exactly To Do, In Progress, and Done, in order.
    expect(
      screen
        .getAllByRole('heading', { level: 3 })
        .map((heading) => heading.textContent),
    ).toEqual(['To Do', 'In Progress', 'Done']);

    await user.selectOptions(
      screen.getByRole('combobox', { name: 'Switch board' }),
      'Personal tasks',
    );

    expect(
      screen.getByRole('heading', { name: 'Personal tasks' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Initial task' }),
    ).toBeInTheDocument();
  });

  it('blocks a whitespace-only board name when creating a board', async () => {
    const user = userEvent.setup();
    persistState(createSavedState());
    render(<App />);

    await user.click(screen.getByRole('button', { name: 'New board' }));
    await user.type(screen.getByRole('textbox', { name: 'Board name' }), '   ');
    await user.keyboard('{Enter}');

    expect(screen.getByText('Enter a title.')).toBeInTheDocument();
  });

  it('toggles the theme and persists the choice across reload', async () => {
    const user = userEvent.setup();
    persistState(createSavedState());
    render(<App />);

    expect(document.documentElement.classList.contains('dark')).toBe(false);
    await user.click(
      screen.getByRole('button', {
        name: 'Light theme, switch to dark theme',
      }),
    );

    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(readStorage(THEME_STORAGE_KEY)).toEqual({
      ok: true,
      value: 'dark',
    });

    cleanup();
    render(<App />);

    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(
      screen.getByRole('button', {
        name: 'Dark theme, switch to light theme',
      }),
    ).toBeInTheDocument();
  });

  it('exports all board data as a downloaded JSON file', async () => {
    const user = userEvent.setup();
    persistState(createSavedStateWithCard());
    render(<App />);

    const createObjectURL = vi.fn<(blob: Blob) => string>(
      () => 'blob:mock-url',
    );
    const revokeObjectURL = vi.fn();
    Object.assign(URL, { createObjectURL, revokeObjectURL });
    const connectedAtClick: boolean[] = [];
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(function (this: HTMLAnchorElement) {
        connectedAtClick.push(this.isConnected);
      });
    // Hold back only the delayed revoke; user-event needs real timers.
    const delayedCallbacks: Array<() => void> = [];
    const realSetTimeout = window.setTimeout.bind(window);
    const setTimeoutSpy = vi.spyOn(window, 'setTimeout').mockImplementation(((
      handler: () => void,
      delay?: number,
      ...args: unknown[]
    ) => {
      if (delay !== undefined && delay >= 10_000) {
        delayedCallbacks.push(handler);
        return 0;
      }
      return realSetTimeout(handler, delay, ...args);
    }) as typeof window.setTimeout);

    try {
      await user.click(screen.getByRole('button', { name: 'Export data' }));

      expect(createObjectURL).toHaveBeenCalledTimes(1);
      const [blob] = createObjectURL.mock.calls[0]!;
      expect(blob.type).toBe('application/json');
      expect(clickSpy).toHaveBeenCalledTimes(1);
      const link = clickSpy.mock.contexts[0] as HTMLAnchorElement;
      expect(link.download).toBe('taskboard-export.json');
      expect(connectedAtClick).toEqual([true]);
      expect(link.isConnected).toBe(false);

      // Revoking at once can cancel a download the browser starts later.
      expect(revokeObjectURL).not.toHaveBeenCalled();
      expect(delayedCallbacks).toHaveLength(1);
      delayedCallbacks[0]!();
      expect(revokeObjectURL).toHaveBeenCalledWith('blob:mock-url');
    } finally {
      setTimeoutSpy.mockRestore();
      clickSpy.mockRestore();
    }
  });

  it('imports a valid export after confirmation', async () => {
    const user = userEvent.setup();
    persistState(createSavedState());
    render(<App />);

    const imported = createSavedStateWithCard();
    imported.boards['board-personal']!.title = 'Imported board';
    const file = new File([JSON.stringify(imported)], 'export.json', {
      type: 'application/json',
    });

    await user.upload(screen.getByLabelText('Import data'), file);
    expect(
      await screen.findByRole('alertdialog', {
        name: 'Replace all board data?',
      }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Replace data' }));

    expect(
      await screen.findByRole('heading', { name: 'Imported board' }),
    ).toBeInTheDocument();
  });

  it('rejects malformed JSON on import and leaves existing data untouched', async () => {
    const user = userEvent.setup();
    persistState(createSavedState());
    render(<App />);

    const file = new File(['{not valid json'], 'export.json', {
      type: 'application/json',
    });

    await user.upload(screen.getByLabelText('Import data'), file);

    expect(
      await screen.findByText(/that file is not valid json/i),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Personal tasks' }),
    ).toBeInTheDocument();
  });

  it('refuses an import file too large to save without reading it', async () => {
    const user = userEvent.setup();
    persistState(createSavedState());
    const readAsText = vi.spyOn(FileReader.prototype, 'readAsText');
    render(<App />);

    const file = new File(['{}'], 'export.json', { type: 'application/json' });
    Object.defineProperty(file, 'size', { value: 10 * 1024 * 1024 + 1 });

    await user.upload(screen.getByLabelText('Import data'), file);

    expect(
      await screen.findByText(/that file is too large/i),
    ).toBeInTheDocument();
    expect(readAsText).not.toHaveBeenCalled();
    expect(
      screen.getByRole('heading', { name: 'Personal tasks' }),
    ).toBeInTheDocument();
    readAsText.mockRestore();
  });

  it('rejects a valid-JSON-but-wrong-shape import and leaves data untouched', async () => {
    const user = userEvent.setup();
    persistState(createSavedState());
    render(<App />);

    const file = new File([JSON.stringify({ hello: 'world' })], 'export.json', {
      type: 'application/json',
    });

    await user.upload(screen.getByLabelText('Import data'), file);

    expect(
      await screen.findByText(/not a valid taskboard export/i),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Personal tasks' }),
    ).toBeInTheDocument();
  });

  it('continues in memory when local storage is unavailable', () => {
    const storageDescriptor = Object.getOwnPropertyDescriptor(
      window,
      'localStorage',
    );
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get: () => {
        throw new Error('blocked');
      },
    });

    try {
      render(<App />);

      expect(
        screen.getByText(/local storage is unavailable/i),
      ).toBeInTheDocument();
      expect(
        screen.getByRole('heading', { name: 'No boards yet' }),
      ).toBeInTheDocument();
    } finally {
      if (storageDescriptor) {
        Object.defineProperty(window, 'localStorage', storageDescriptor);
      }
    }
  });

  it('filters cards by title or description and pauses dragging meanwhile', async () => {
    const user = userEvent.setup();
    const state = createSavedStateWithCard();
    const board = state.boards['board-personal']!;
    board.columns['column-todo']!.cardIds.push('card-other');
    board.cards['card-other'] = {
      id: 'card-other',
      title: 'Write release notes',
      description: 'Mention the export fix',
      createdAt: 2,
      updatedAt: 2,
    };
    persistState(state);
    render(<App />);

    const filter = screen.getByRole('searchbox', { name: 'Filter cards' });
    await user.type(filter, 'EXPORT');

    expect(
      screen.getByRole('heading', { name: 'Write release notes' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('heading', { name: 'Initial task' }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(/1 matching card\. Dragging is paused/),
    ).toBeInTheDocument();

    await user.clear(filter);
    await user.type(filter, 'nothing like this');
    expect(screen.getAllByText('No matching cards.').length).toBeGreaterThan(0);

    await user.clear(filter);
    expect(
      screen.getByRole('heading', { name: 'Initial task' }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Dragging is paused/)).not.toBeInTheDocument();
  });
});
