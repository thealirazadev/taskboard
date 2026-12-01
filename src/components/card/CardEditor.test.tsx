import { fireEvent, render, screen } from '@testing-library/react';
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

function savedCard() {
  const result = loadPersistedState();
  if (!result.ok || !result.value) {
    throw new Error('Expected saved board data.');
  }
  return result.value.boards['board-personal']?.cards['card-task'];
}

async function openEditorWithEdits() {
  const user = userEvent.setup();
  persistState(createSavedState());
  render(<App />);

  await user.click(
    screen.getByRole('button', { name: 'Edit card Initial task' }),
  );
  const descriptionInput = screen.getByRole('textbox', {
    name: 'Description',
  });
  await user.clear(descriptionInput);
  await user.type(descriptionInput, 'Half-written notes');
  return { user, descriptionInput };
}

beforeEach(() => {
  removeStorage(BOARD_STORAGE_KEY);
});

afterEach(() => {
  removeStorage(BOARD_STORAGE_KEY);
});

describe('CardEditor unsaved changes', () => {
  it('asks before Escape discards edits, and keeps them on request', async () => {
    const { user, descriptionInput } = await openEditorWithEdits();

    await user.keyboard('{Escape}');

    expect(
      screen.getByRole('dialog', { name: 'Edit Initial task' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('group', {
        name: 'Discard your unsaved changes to this card?',
      }),
    ).toBeInTheDocument();
    const keepEditing = screen.getByRole('button', { name: 'Keep editing' });
    expect(keepEditing).toHaveFocus();

    await user.click(keepEditing);

    expect(screen.queryByRole('group')).not.toBeInTheDocument();
    expect(descriptionInput).toHaveValue('Half-written notes');
    expect(descriptionInput).toHaveFocus();

    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(savedCard()?.description).toBe('Half-written notes');
  });

  it('treats a second Escape as keep editing', async () => {
    const { user, descriptionInput } = await openEditorWithEdits();

    await user.keyboard('{Escape}');
    await user.keyboard('{Escape}');

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.queryByRole('group')).not.toBeInTheDocument();
    expect(descriptionInput).toHaveValue('Half-written notes');
    expect(descriptionInput).toHaveFocus();
  });

  it('asks before a click outside discards edits, and discards on confirm', async () => {
    const { user } = await openEditorWithEdits();
    const overlay = screen.getByRole('dialog').parentElement!;

    fireEvent.mouseDown(overlay);

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Discard changes' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(savedCard()?.description).toBe('Initial details');
    expect(
      screen.getByRole('button', { name: 'Edit card Initial task' }),
    ).toHaveFocus();
  });

  it('still closes at once when nothing changed', async () => {
    const user = userEvent.setup();
    persistState(createSavedState());
    render(<App />);

    await user.click(
      screen.getByRole('button', { name: 'Edit card Initial task' }),
    );
    fireEvent.mouseDown(screen.getByRole('dialog').parentElement!);

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('lets the Cancel button discard edits without asking', async () => {
    const { user } = await openEditorWithEdits();

    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(savedCard()?.description).toBe('Initial details');
  });
});
