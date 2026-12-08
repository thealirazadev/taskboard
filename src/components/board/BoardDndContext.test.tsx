import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { App } from '../../App';
import { BOARD_STORAGE_KEY } from '../../storage/constants';
import { removeStorage } from '../../storage/localStorageDriver';
import { loadPersistedState, persistState } from '../../storage/persistence';
import type { PersistedState } from '../../types/board';

vi.mock('../../lib/logger', () => ({
  logger: { warn: vi.fn(), error: vi.fn() },
}));

const COLUMN_WIDTH = 300;
const ROW_HEIGHT = 100;

/**
 * jsdom has no layout, so give every list item in a column a fixed slot:
 * columns side by side, items stacked top to bottom. That is enough for
 * dnd-kit's keyboard sensor to move between drop targets.
 */
function fakeLayout(this: Element): DOMRect {
  const item = this.closest('ul[aria-label$=" cards"] > li');
  const list = item?.parentElement;
  const column = list?.closest('section[aria-labelledby^="column-"]');
  if (!item || !list || !column) {
    return new DOMRect(0, 0, 0, 0);
  }

  const columns = Array.from(
    document.querySelectorAll('section[aria-labelledby^="column-"]'),
  );
  const x = columns.indexOf(column) * COLUMN_WIDTH;
  const y = ROW_HEIGHT + Array.from(list.children).indexOf(item) * ROW_HEIGHT;
  return new DOMRect(x, y, COLUMN_WIDTH - 20, ROW_HEIGHT - 20);
}

function card(id: string) {
  return { id, title: id, description: '', createdAt: 1, updatedAt: 1 };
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
          todo: { id: 'todo', title: 'To Do', cardIds: ['Alpha', 'Bravo'] },
          doing: { id: 'doing', title: 'In Progress', cardIds: ['Charlie'] },
          done: { id: 'done', title: 'Done', cardIds: [] },
        },
        cards: {
          Alpha: card('Alpha'),
          Bravo: card('Bravo'),
          Charlie: card('Charlie'),
        },
        createdAt: 1,
        updatedAt: 1,
      },
    },
  };
}

async function press(code: string, target: Element = document.body) {
  await act(async () => {
    fireEvent.keyDown(target, { code, key: code });
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

function announcement(): string {
  return (
    document.querySelector('[id^="DndLiveRegion"]')?.textContent?.trim() ?? ''
  );
}

function savedCardIds(columnId: string): string[] {
  const result = loadPersistedState();
  if (!result.ok || !result.value) {
    throw new Error('Expected saved board data.');
  }
  return result.value.boards.board!.columns[columnId]!.cardIds;
}

beforeEach(() => {
  removeStorage(BOARD_STORAGE_KEY);
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(
    fakeLayout,
  );
});

afterEach(() => {
  vi.restoreAllMocks();
  removeStorage(BOARD_STORAGE_KEY);
});

describe('BoardDndContext keyboard drop targets', () => {
  it('moves a card below the last card of another column', async () => {
    persistState(createState());
    render(<App />);

    const handle = screen.getByRole('button', { name: 'Drag card Alpha' });
    handle.focus();
    await press('Space', handle);
    await press('ArrowRight');
    await press('ArrowDown');
    await press('Space');

    expect(savedCardIds('todo')).toEqual(['Bravo']);
    expect(savedCardIds('doing')).toEqual(['Charlie', 'Alpha']);
  });

  it('still moves a card above a card in another column', async () => {
    persistState(createState());
    render(<App />);

    const handle = screen.getByRole('button', { name: 'Drag card Bravo' });
    handle.focus();
    await press('Space', handle);
    await press('ArrowRight');
    await press('Space');

    expect(savedCardIds('todo')).toEqual(['Alpha']);
    expect(savedCardIds('doing')).toEqual(['Bravo', 'Charlie']);
  });

  it('moves a card to the end of its own column', async () => {
    persistState(createState());
    render(<App />);

    const handle = screen.getByRole('button', { name: 'Drag card Alpha' });
    handle.focus();
    await press('Space', handle);
    await press('ArrowDown');
    await press('ArrowDown');
    await press('Space');

    expect(savedCardIds('todo')).toEqual(['Bravo', 'Alpha']);
    expect(savedCardIds('doing')).toEqual(['Charlie']);
  });

  it('does not offer the end drop target while a filter is on', () => {
    persistState(createState());
    const { container } = render(<App />);
    expect(
      container.querySelectorAll('[data-drop-target="column-end"]'),
    ).toHaveLength(2);

    fireEvent.change(screen.getByRole('searchbox', { name: 'Filter cards' }), {
      target: { value: 'Alpha' },
    });

    expect(
      container.querySelectorAll('[data-drop-target="column-end"]'),
    ).toHaveLength(0);
    expect(
      within(screen.getByRole('list', { name: 'To Do cards' })).getAllByRole(
        'listitem',
      ),
    ).toHaveLength(1);
  });
});

describe('BoardDndContext announcements', () => {
  it('tells where in another column the card is over and where it lands', async () => {
    persistState(createState());
    render(<App />);

    const handle = screen.getByRole('button', { name: 'Drag card Alpha' });
    handle.focus();
    await press('Space', handle);
    await press('ArrowRight');
    expect(announcement()).toBe(
      'Card "Alpha" is over position 1 of 2 in column "In Progress".',
    );

    await press('ArrowDown');
    expect(announcement()).toBe(
      'Card "Alpha" is over position 2 of 2 in column "In Progress".',
    );

    await press('Space');
    expect(announcement()).toBe(
      'Card "Alpha" was dropped at position 2 of 2 in column "In Progress".',
    );
    expect(savedCardIds('doing')).toEqual(['Charlie', 'Alpha']);
  });

  it("counts positions within the card's own column", async () => {
    persistState(createState());
    render(<App />);

    const handle = screen.getByRole('button', { name: 'Drag card Alpha' });
    handle.focus();
    await press('Space', handle);
    await press('ArrowDown');
    expect(announcement()).toBe(
      'Card "Alpha" is over position 2 of 2 in column "To Do".',
    );

    await press('ArrowDown');
    // The end-of-column target is still the last position, not a third one.
    expect(announcement()).toBe(
      'Card "Alpha" is over position 2 of 2 in column "To Do".',
    );

    await press('Space');
    expect(announcement()).toBe(
      'Card "Alpha" was dropped at position 2 of 2 in column "To Do".',
    );
    expect(savedCardIds('todo')).toEqual(['Bravo', 'Alpha']);
  });
});
