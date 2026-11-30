import { useEffect, useRef, useState } from 'react';

import { useBoardState } from '../../hooks/useBoardState';

type Direction = 'left' | 'right';

interface ColumnMoveControlsProps {
  boardId: string;
  columnId: string;
  title: string;
}

const buttonClassName =
  'min-h-10 min-w-10 rounded-md border border-border bg-surface px-2 py-2 text-sm font-medium hover:bg-background disabled:cursor-not-allowed disabled:opacity-40';

/** Moves a column one place left or right. Buttons rather than dragging keep
 * column order fully operable from the keyboard and by screen reader. */
export function ColumnMoveControls({
  boardId,
  columnId,
  title,
}: ColumnMoveControlsProps) {
  const { state, dispatch } = useBoardState();
  const leftRef = useRef<HTMLButtonElement>(null);
  const rightRef = useRef<HTMLButtonElement>(null);
  const [message, setMessage] = useState('');
  const [refocus, setRefocus] = useState<Direction | null>(null);
  const columnOrder = state.boards[boardId]?.columnOrder ?? [];
  const index = columnOrder.indexOf(columnId);
  const count = columnOrder.length;

  // Reordering moves this column's DOM node, which can drop focus, and the
  // pressed button is disabled once the column reaches an edge. Put focus
  // back on the pressed button, or on its partner when it is disabled.
  useEffect(() => {
    if (!refocus) {
      return;
    }

    const pressed = refocus === 'left' ? leftRef.current : rightRef.current;
    const partner = refocus === 'left' ? rightRef.current : leftRef.current;
    (pressed && !pressed.disabled ? pressed : partner)?.focus();
    setRefocus(null);
  }, [refocus]);

  if (index === -1 || count < 2) {
    return null;
  }

  function move(direction: Direction): void {
    const toIndex = direction === 'left' ? index - 1 : index + 1;
    if (toIndex < 0 || toIndex >= count) {
      return;
    }

    dispatch({
      type: 'MOVE_COLUMN',
      boardId,
      columnId,
      toIndex,
      updatedAt: Date.now(),
    });
    setMessage(
      `Moved column "${title}" to position ${toIndex + 1} of ${count}.`,
    );
    setRefocus(direction);
  }

  return (
    <>
      <button
        ref={leftRef}
        type="button"
        aria-label={`Move column ${title} left`}
        disabled={index === 0}
        onClick={() => move('left')}
        className={buttonClassName}
      >
        <span aria-hidden="true">&#8592;</span>
      </button>
      <button
        ref={rightRef}
        type="button"
        aria-label={`Move column ${title} right`}
        disabled={index === count - 1}
        onClick={() => move('right')}
        className={buttonClassName}
      >
        <span aria-hidden="true">&#8594;</span>
      </button>
      <span role="status" className="sr-only">
        {message}
      </span>
    </>
  );
}
