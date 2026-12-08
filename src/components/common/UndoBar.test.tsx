import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { App } from '../../App';
import { useBoardState } from '../../hooks/useBoardState';
import { BoardProvider } from '../../state/BoardContext';
import { UndoProvider } from '../../state/UndoContext';
import { BOARD_STORAGE_KEY } from '../../storage/constants';
import { removeStorage } from '../../storage/localStorageDriver';
import { loadPersistedState, persistState } from '../../storage/persistence';
import type { PersistedState } from '../../types/board';
import { AppShell } from '../AppShell';

vi.mock('../../lib/logger', () => ({
  logger: { warn: vi.fn(), error: vi.fn() },
}));

function card(id: string, title: string) {
  return { id, title, description: '', createdAt: 1, updatedAt: 1 };
}

function createSavedState(): PersistedState {
  return {
    version: 1,
    boardOrder: ['board'],
    activeBoardId: 'board',
    boards: {
      board: {
        id: 'board',
        title: 'Work',
        columnOrder: ['todo', 'done'],
        columns: {
          todo: { id: 'todo', title: 'To Do', cardIds: ['a', 'b', 'c'] },
          done: { id: 'done', title: 'Done', cardIds: [] },
        },
        cards: {
          a: card('a', 'First'),
          b: card('b', 'Second'),
          c: card('c', 'Third'),
        },
        createdAt: 1,
        updatedAt: 1,
      },
    },
  };
}

function cardTitlesIn(columnName: string): string[] {
  const list = screen.getByRole('list', { name: `${columnName} cards` });
  return within(list)
    .queryAllByRole('heading', { level: 4 })
    .map((heading) => heading.textContent ?? '');
}

async function deleteCard(
  user: ReturnType<typeof userEvent.setup>,
  title: string,
) {
  await user.click(
    screen.getByRole('button', { name: `Delete card ${title}` }),
  );
  await user.click(screen.getByRole('button', { name: 'Delete card' }));
}

beforeEach(() => {
  removeStorage(BOARD_STORAGE_KEY);
  persistState(createSavedState());
});

afterEach(() => {
  removeStorage(BOARD_STORAGE_KEY);
});

describe('undo after deleting', () => {
  it('puts a deleted card back in place and saves it', async () => {
    const user = userEvent.setup();
    render(<App />);

    await deleteCard(user, 'Second');
    expect(cardTitlesIn('To Do')).toEqual(['First', 'Third']);
    expect(screen.getByText('Deleted card "Second".')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Undo' }));

    expect(cardTitlesIn('To Do')).toEqual(['First', 'Second', 'Third']);
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
    expect(screen.getByRole('heading', { name: 'To Do' })).toHaveFocus();

    const saved = loadPersistedState();
    expect(
      saved.ok && saved.value?.boards.board?.columns.todo?.cardIds,
    ).toEqual(['a', 'b', 'c']);
  });

  it('restores a deleted column with all of its cards', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(
      screen.getByRole('button', { name: 'Delete column To Do' }),
    );
    await user.click(screen.getByRole('button', { name: 'Delete column' }));
    expect(screen.queryByRole('heading', { name: 'To Do' })).toBeNull();
    expect(
      screen.getByText('Deleted column "To Do" and its 3 cards.'),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Undo' }));

    const headings = screen
      .getAllByRole('heading', { level: 3 })
      .map((heading) => heading.textContent);
    expect(headings).toEqual(['To Do', 'Done']);
    expect(cardTitlesIn('To Do')).toEqual(['First', 'Second', 'Third']);
    expect(screen.getByRole('heading', { name: 'To Do' })).toHaveFocus();
  });

  it('undoes with Ctrl+Z when focus is not in a text field', async () => {
    const user = userEvent.setup();
    render(<App />);

    await deleteCard(user, 'First');
    expect(screen.getByRole('heading', { name: 'To Do' })).toHaveFocus();
    await user.keyboard('{Control>}z{/Control}');

    expect(cardTitlesIn('To Do')).toEqual(['First', 'Second', 'Third']);
  });

  it('leaves Ctrl+Z alone while typing in a field', async () => {
    const user = userEvent.setup();
    render(<App />);

    await deleteCard(user, 'First');
    await user.click(screen.getByRole('searchbox', { name: 'Filter cards' }));
    await user.keyboard('{Control>}z{/Control}');

    expect(cardTitlesIn('To Do')).toEqual(['Second', 'Third']);
    expect(screen.getByRole('button', { name: 'Undo' })).toBeInTheDocument();
  });

  it('only keeps the most recent deletion', async () => {
    const user = userEvent.setup();
    render(<App />);

    await deleteCard(user, 'First');
    await deleteCard(user, 'Third');
    expect(screen.getByText('Deleted card "Third".')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Undo' }));

    expect(cardTitlesIn('To Do')).toEqual(['Second', 'Third']);
  });

  it('can be dismissed without restoring anything', async () => {
    const user = userEvent.setup();
    render(<App />);

    await deleteCard(user, 'First');
    await user.click(screen.getByRole('button', { name: 'Dismiss undo' }));

    expect(screen.queryByText(/Deleted card/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
    expect(cardTitlesIn('To Do')).toEqual(['Second', 'Third']);
  });

  it('brings the deleted card back into view after switching boards', async () => {
    // Undo stays offered after a board switch; restoring into a board that
    // is not on screen looked like nothing happened.
    const saved = createSavedState();
    saved.boardOrder.push('home');
    saved.boards.home = {
      id: 'home',
      title: 'Home',
      columnOrder: ['chores'],
      columns: { chores: { id: 'chores', title: 'Chores', cardIds: [] } },
      cards: {},
      createdAt: 1,
      updatedAt: 1,
    };
    persistState(saved);
    const user = userEvent.setup();
    render(<App />);

    await deleteCard(user, 'Second');
    await user.selectOptions(
      screen.getByRole('combobox', { name: 'Switch board' }),
      'Home',
    );
    expect(screen.getByRole('heading', { name: 'Chores' })).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Undo' }));

    expect(
      screen.getByRole('heading', { level: 2, name: 'Work' }),
    ).toBeVisible();
    expect(cardTitlesIn('To Do')).toEqual(['First', 'Second', 'Third']);
    expect(screen.getByRole('heading', { name: 'To Do' })).toHaveFocus();
  });

  it('explains when a card cannot come back because its column is gone', async () => {
    const user = userEvent.setup();
    render(
      <BoardProvider>
        <UndoProvider>
          <DeleteColumnBehindUndo />
          <AppShell />
        </UndoProvider>
      </BoardProvider>,
    );

    await deleteCard(user, 'First');
    await user.click(
      screen.getByRole('button', { name: 'Remove To Do directly' }),
    );
    await user.click(screen.getByRole('button', { name: 'Undo' }));

    expect(
      screen.getByText(
        'The card could not be restored because its column no longer exists.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'First' })).toBeNull();
  });
});

/** Deletes a column without offering undo, standing in for a change made
 * elsewhere (another tab or an import) after the card was deleted. */
function DeleteColumnBehindUndo() {
  const { dispatch } = useBoardState();
  return (
    <button
      type="button"
      onClick={() =>
        dispatch({
          type: 'DELETE_COLUMN',
          boardId: 'board',
          columnId: 'todo',
          updatedAt: 2,
        })
      }
    >
      Remove To Do directly
    </button>
  );
}
