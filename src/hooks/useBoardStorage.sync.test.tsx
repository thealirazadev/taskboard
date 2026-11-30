import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { App } from '../App';
import { BOARD_STORAGE_KEY } from '../storage/constants';
import {
  readStorage,
  removeStorage,
  writeStorage,
} from '../storage/localStorageDriver';
import { loadPersistedState, persistState } from '../storage/persistence';
import type { Board, PersistedState } from '../types/board';

vi.mock('../lib/logger', () => ({
  logger: { warn: vi.fn(), error: vi.fn() },
}));

function createBoard(id: string, title: string): Board {
  return {
    id,
    title,
    columnOrder: [`${id}-todo`],
    columns: {
      [`${id}-todo`]: { id: `${id}-todo`, title: 'To Do', cardIds: [] },
    },
    cards: {},
    createdAt: 1,
    updatedAt: 1,
  };
}

function createState(): PersistedState {
  return {
    version: 1,
    boardOrder: ['work', 'home'],
    activeBoardId: 'work',
    boards: {
      work: createBoard('work', 'Work board'),
      home: createBoard('home', 'Home board'),
    },
  };
}

function addCard(state: PersistedState, boardId: string, title: string) {
  const board = state.boards[boardId]!;
  const cardId = `card-${title}`;
  board.columns[`${boardId}-todo`]!.cardIds.push(cardId);
  board.cards[cardId] = {
    id: cardId,
    title,
    description: '',
    createdAt: 2,
    updatedAt: 2,
  };
}

/** Stands in for another tab: it writes storage, and only this tab hears it. */
function writeFromOtherTab(
  serialized: string | null,
  key: string | null = BOARD_STORAGE_KEY,
) {
  act(() => {
    if (serialized === null) {
      removeStorage(BOARD_STORAGE_KEY);
    } else {
      writeStorage(BOARD_STORAGE_KEY, serialized);
    }
    window.dispatchEvent(
      new StorageEvent('storage', { key, newValue: serialized }),
    );
  });
}

beforeEach(() => {
  removeStorage(BOARD_STORAGE_KEY);
});

afterEach(() => {
  removeStorage(BOARD_STORAGE_KEY);
});

describe('board storage across tabs', () => {
  it('shows edits from another tab and keeps them on the next local edit', async () => {
    const user = userEvent.setup();
    persistState(createState());
    render(<App />);

    const otherTab = createState();
    addCard(otherTab, 'work', 'From the other tab');
    writeFromOtherTab(JSON.stringify(otherTab));

    const column = screen.getByRole('region', { name: 'To Do' });
    expect(
      within(column).getByRole('heading', { name: 'From the other tab' }),
    ).toBeInTheDocument();

    await user.click(within(column).getByRole('button', { name: 'Add card' }));
    await user.type(
      within(column).getByRole('textbox', { name: 'Card title for To Do' }),
      'From this tab',
    );
    await user.click(within(column).getByRole('button', { name: 'Add card' }));

    const saved = loadPersistedState();
    expect(saved.ok).toBe(true);
    const titles =
      saved.ok && saved.value
        ? Object.values(saved.value.boards.work!.cards).map((c) => c.title)
        : [];
    expect(titles.sort()).toEqual(['From the other tab', 'From this tab']);
  });

  it('keeps showing its own board when another tab switches boards', () => {
    persistState(createState());
    render(<App />);

    const otherTab = createState();
    otherTab.activeBoardId = 'home';
    otherTab.boards.home!.title = 'Home board renamed';
    writeFromOtherTab(JSON.stringify(otherTab));

    expect(
      screen.getByRole('heading', { name: 'Work board' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('option', { name: 'Home board renamed' }),
    ).toBeInTheDocument();
    // Adopting the other tab's data must not write it straight back.
    expect(readStorage(BOARD_STORAGE_KEY)).toEqual({
      ok: true,
      value: JSON.stringify(otherTab),
    });
  });

  it('follows another tab that clears all storage', () => {
    persistState(createState());
    render(<App />);

    writeFromOtherTab(null, null);

    expect(
      screen.getByRole('heading', { name: 'No boards yet' }),
    ).toBeInTheDocument();
  });

  it('ignores unrelated keys and unreadable data from another tab', () => {
    persistState(createState());
    render(<App />);

    act(() => {
      window.dispatchEvent(
        new StorageEvent('storage', { key: 'something-else', newValue: '' }),
      );
    });
    writeFromOtherTab('{broken');

    expect(
      screen.getByRole('heading', { name: 'Work board' }),
    ).toBeInTheDocument();
  });

  it('recovers from corrupt data once another tab saves valid data', async () => {
    const user = userEvent.setup();
    writeStorage(BOARD_STORAGE_KEY, '{broken');
    render(<App />);
    expect(
      screen.getByText(/saved board data could not be opened/i),
    ).toBeInTheDocument();

    writeFromOtherTab(JSON.stringify(createState()));

    expect(
      screen.queryByText(/saved board data could not be opened/i),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Work board' }),
    ).toBeInTheDocument();

    // The tab saves again now that storage holds valid data.
    await user.selectOptions(
      screen.getByRole('combobox', { name: 'Switch board' }),
      'home',
    );
    const saved = loadPersistedState();
    expect(saved.ok && saved.value?.activeBoardId).toBe('home');
  });
});
