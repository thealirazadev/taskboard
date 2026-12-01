import { useDroppable } from '@dnd-kit/core';
import {
  SortableContext,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';

import { Card } from '../card/Card';
import { AddCardForm } from './AddCardForm';
import { ColumnHeader } from './ColumnHeader';
import type { Card as CardData, Column as ColumnData } from '../../types/board';

interface ColumnProps {
  boardId: string;
  column: ColumnData;
  cards: CardData[];
  /** A filter hides some cards; positions would be wrong, so sorting is paused. */
  filtering?: boolean;
}

/** Drop target that places a card at the end of a column. Sortable cards only
 * accept a card before themselves, so without this target a card could never
 * be dropped below the last card of another column, nor into an empty one. */
function ColumnEndDropTarget({
  columnId,
  isEmpty,
}: {
  columnId: string;
  isEmpty: boolean;
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: `column-${columnId}-end`,
    data: { type: 'card', cardId: '', columnId },
  });

  if (isEmpty) {
    return (
      <li
        ref={setNodeRef}
        className={`rounded-md border border-dashed px-3 py-6 text-center text-sm text-muted ${
          isOver ? 'border-accent bg-drop-target' : 'border-border'
        }`}
      >
        No cards. Add one below.
      </li>
    );
  }

  return (
    <li
      ref={setNodeRef}
      aria-hidden="true"
      data-drop-target="column-end"
      className={`h-6 rounded-md border border-dashed ${
        isOver ? 'border-accent bg-drop-target' : 'border-transparent'
      }`}
    />
  );
}

export function Column({
  boardId,
  column,
  cards,
  filtering = false,
}: ColumnProps) {
  const headingId = `column-${column.id}-heading`;

  return (
    <section
      aria-labelledby={headingId}
      className="min-w-0 rounded-lg border border-border bg-surface p-3"
    >
      <ColumnHeader
        boardId={boardId}
        columnId={column.id}
        headingId={headingId}
        title={column.title}
        cardCount={cards.length}
      />
      <SortableContext
        items={cards.map((card) => card.id)}
        strategy={verticalListSortingStrategy}
        disabled={filtering}
      >
        <ul aria-label={`${column.title} cards`} className="space-y-2">
          {cards.length === 0 && filtering ? (
            <li className="px-3 py-6 text-center text-sm text-muted">
              No matching cards.
            </li>
          ) : (
            <>
              {cards.map((card) => (
                <li key={card.id}>
                  <Card boardId={boardId} columnId={column.id} card={card} />
                </li>
              ))}
              {filtering ? null : (
                <ColumnEndDropTarget
                  columnId={column.id}
                  isEmpty={cards.length === 0}
                />
              )}
            </>
          )}
        </ul>
      </SortableContext>
      <AddCardForm
        boardId={boardId}
        columnId={column.id}
        columnTitle={column.title}
      />
    </section>
  );
}
