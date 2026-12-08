import { useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';

import { useBoardState } from '../../hooks/useBoardState';
import { useReturnFocus } from '../../hooks/useReturnFocus';
import { createId } from '../../lib/id';
import { cancelOnEscape } from '../../lib/keyboard';
import { logger } from '../../lib/logger';
import { validateTitle } from '../../lib/validation';
import { selectBoards } from '../../state/selectors';

const DEFAULT_COLUMN_TITLES = ['To Do', 'In Progress', 'Done'] as const;

const TITLE_ERROR_ID = 'new-board-title-error';

export function BoardSwitcher() {
  const { state, dispatch, showError } = useBoardState();
  const boards = selectBoards(state);
  const [isCreating, setIsCreating] = useState(false);
  const [title, setTitle] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const openButtonRef = useReturnFocus<HTMLButtonElement>(isCreating);

  function closeForm(): void {
    setIsCreating(false);
    setTitle('');
    setValidationError(null);
  }

  function handleSwitch(event: ChangeEvent<HTMLSelectElement>): void {
    dispatch({ type: 'SWITCH_BOARD', boardId: event.target.value });
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const titleResult = validateTitle(title);
    if (!titleResult.ok) {
      setValidationError(titleResult.error);
      return;
    }

    // A new board starts with To Do, In Progress, and Done, in that order,
    // so it is usable without first adding columns.
    const ids = [createId(), createId(), createId(), createId()];
    const failed = ids.find((result) => !result.ok);
    if (failed && !failed.ok) {
      logger.error('A board id could not be created.', { error: failed.error });
      showError('The board could not be created. Please try again.');
      return;
    }
    const values = ids.map((result) => (result.ok ? result.value : ''));
    const boardId = values[0] ?? '';
    const columnIds = values.slice(1);
    const columns = Object.fromEntries(
      DEFAULT_COLUMN_TITLES.map((title, index) => {
        const id = columnIds[index] ?? '';
        return [id, { id, title, cardIds: [] }];
      }),
    );

    const now = Date.now();
    dispatch({
      type: 'ADD_BOARD',
      board: {
        id: boardId,
        title: titleResult.value,
        columnOrder: columnIds,
        columns,
        cards: {},
        createdAt: now,
        updatedAt: now,
      },
    });
    closeForm();
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {boards.length > 0 ? (
        <div>
          <label htmlFor="board-switcher" className="sr-only">
            Switch board
          </label>
          <select
            id="board-switcher"
            value={state.activeBoardId ?? ''}
            onChange={handleSwitch}
            className="min-h-10 rounded-md border border-border bg-surface px-3 py-2 text-sm"
          >
            {boards.map((board) => (
              <option key={board.id} value={board.id}>
                {board.title}
              </option>
            ))}
          </select>
        </div>
      ) : null}
      {isCreating ? (
        <form
          onSubmit={handleSubmit}
          onKeyDown={cancelOnEscape(closeForm)}
          className="flex flex-wrap items-start gap-2"
          noValidate
        >
          <div>
            <label htmlFor="new-board-title" className="sr-only">
              Board name
            </label>
            <input
              id="new-board-title"
              autoFocus
              placeholder="Board name"
              value={title}
              onChange={(event) => {
                setTitle(event.target.value);
                if (validationError) {
                  setValidationError(null);
                }
              }}
              aria-invalid={validationError ? true : undefined}
              aria-describedby={validationError ? TITLE_ERROR_ID : undefined}
              className="min-h-10 rounded-sm border border-border bg-surface px-3 py-2 text-base focus:border-accent"
            />
            {validationError ? (
              <p id={TITLE_ERROR_ID} className="mt-2 text-sm text-danger">
                {validationError}
              </p>
            ) : null}
          </div>
          <button
            type="submit"
            className="min-h-10 rounded-md bg-accent px-4 py-2 text-sm font-medium text-accent-contrast hover:bg-accent-hover"
          >
            Create board
          </button>
          <button
            type="button"
            onClick={closeForm}
            className="min-h-10 rounded-md border border-border bg-surface px-4 py-2 text-sm font-medium hover:bg-background"
          >
            Cancel
          </button>
        </form>
      ) : (
        <button
          ref={openButtonRef}
          type="button"
          onClick={() => setIsCreating(true)}
          className="min-h-10 rounded-md border border-border bg-surface px-4 py-2 text-sm font-medium hover:bg-background"
        >
          New board
        </button>
      )}
    </div>
  );
}
