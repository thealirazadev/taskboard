import {
  formatCount,
  isAcceptableDescription,
  isAcceptableTitle,
  MAX_DESCRIPTION_LENGTH,
  MAX_TITLE_LENGTH,
} from '../lib/validation';
import type { PersistedState } from '../types/board';
import type { Result } from '../types/result';
import { CURRENT_SCHEMA_VERSION } from './constants';

export interface SchemaError {
  kind: 'invalid-schema' | 'text-too-long';
  message: string;
}

function invalid(message: string): Result<never, SchemaError> {
  return { ok: false, error: { kind: 'invalid-schema', message } };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

// Ids come from untrusted JSON, so check own keys only: `in` would accept
// inherited names such as "toString" or "constructor" as saved entities.
function hasOwnKey(record: Record<string, unknown>, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(record, key);
}

function isTimestamp(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function readIdArray(
  value: unknown,
  fieldName: string,
): Result<string[], SchemaError> {
  if (
    !Array.isArray(value) ||
    !value.every((item) => typeof item === 'string')
  ) {
    return invalid(`${fieldName} must be an array of ids.`);
  }

  if (new Set(value).size !== value.length) {
    return invalid(`${fieldName} must not contain duplicate ids.`);
  }

  return { ok: true, value };
}

function hasExactIds(
  order: string[],
  record: Record<string, unknown>,
): boolean {
  const keys = Object.keys(record);
  return (
    order.length === keys.length && order.every((id) => hasOwnKey(record, id))
  );
}

function validateCard(
  value: unknown,
  expectedId: string,
): Result<void, SchemaError> {
  if (!isRecord(value)) {
    return invalid(`Card ${expectedId} must be an object.`);
  }

  if (value.id !== expectedId) {
    return invalid(`Card map key ${expectedId} must match its id.`);
  }

  if (typeof value.title !== 'string' || value.title.trim().length === 0) {
    return invalid(`Card ${expectedId} must have a title.`);
  }

  if (typeof value.description !== 'string') {
    return invalid(`Card ${expectedId} must have a string description.`);
  }

  if (!isTimestamp(value.createdAt) || !isTimestamp(value.updatedAt)) {
    return invalid(`Card ${expectedId} must have valid timestamps.`);
  }

  if (value.createdAt > value.updatedAt) {
    return invalid(`Card ${expectedId} timestamps are out of order.`);
  }

  return { ok: true, value: undefined };
}

function validateColumn(
  value: unknown,
  expectedId: string,
): Result<string[], SchemaError> {
  if (!isRecord(value)) {
    return invalid(`Column ${expectedId} must be an object.`);
  }

  if (value.id !== expectedId) {
    return invalid(`Column map key ${expectedId} must match its id.`);
  }

  if (typeof value.title !== 'string' || value.title.trim().length === 0) {
    return invalid(`Column ${expectedId} must have a title.`);
  }

  return readIdArray(value.cardIds, `Column ${expectedId} cardIds`);
}

function validateBoard(
  value: unknown,
  expectedId: string,
): Result<void, SchemaError> {
  if (!isRecord(value)) {
    return invalid(`Board ${expectedId} must be an object.`);
  }

  if (value.id !== expectedId) {
    return invalid(`Board map key ${expectedId} must match its id.`);
  }

  if (typeof value.title !== 'string' || value.title.trim().length === 0) {
    return invalid(`Board ${expectedId} must have a title.`);
  }

  if (!isTimestamp(value.createdAt) || !isTimestamp(value.updatedAt)) {
    return invalid(`Board ${expectedId} must have valid timestamps.`);
  }

  if (value.createdAt > value.updatedAt) {
    return invalid(`Board ${expectedId} timestamps are out of order.`);
  }

  if (!isRecord(value.columns) || !isRecord(value.cards)) {
    return invalid(`Board ${expectedId} must contain columns and cards.`);
  }

  const columnOrderResult = readIdArray(
    value.columnOrder,
    `Board ${expectedId} columnOrder`,
  );
  if (!columnOrderResult.ok) {
    return columnOrderResult;
  }

  if (!hasExactIds(columnOrderResult.value, value.columns)) {
    return invalid(`Board ${expectedId} columnOrder must match its columns.`);
  }

  for (const [cardId, card] of Object.entries(value.cards)) {
    const cardResult = validateCard(card, cardId);
    if (!cardResult.ok) {
      return cardResult;
    }
  }

  const placedCardIds = new Set<string>();
  for (const [columnId, column] of Object.entries(value.columns)) {
    const columnResult = validateColumn(column, columnId);
    if (!columnResult.ok) {
      return columnResult;
    }

    for (const cardId of columnResult.value) {
      if (!hasOwnKey(value.cards, cardId)) {
        return invalid(
          `Column ${columnId} references a card that does not exist.`,
        );
      }

      if (placedCardIds.has(cardId)) {
        return invalid(`Card ${cardId} must appear in exactly one column.`);
      }

      placedCardIds.add(cardId);
    }
  }

  if (placedCardIds.size !== Object.keys(value.cards).length) {
    return invalid(`Board ${expectedId} must not contain orphaned cards.`);
  }

  return { ok: true, value: undefined };
}

export function validatePersistedState(
  value: unknown,
): Result<PersistedState, SchemaError> {
  if (!isRecord(value)) {
    return invalid('Saved data must be an object.');
  }

  if (value.version !== CURRENT_SCHEMA_VERSION) {
    return invalid('Saved data uses an unexpected version.');
  }

  if (!isRecord(value.boards)) {
    return invalid('Saved data must contain boards.');
  }

  const boardOrderResult = readIdArray(value.boardOrder, 'boardOrder');
  if (!boardOrderResult.ok) {
    return boardOrderResult;
  }

  if (!hasExactIds(boardOrderResult.value, value.boards)) {
    return invalid('boardOrder must match the saved boards.');
  }

  for (const [boardId, board] of Object.entries(value.boards)) {
    const boardResult = validateBoard(board, boardId);
    if (!boardResult.ok) {
      return boardResult;
    }
  }

  if (value.activeBoardId !== null && typeof value.activeBoardId !== 'string') {
    return invalid('activeBoardId must be an id or null.');
  }

  if (boardOrderResult.value.length === 0 && value.activeBoardId !== null) {
    return invalid('An empty state cannot have an active board.');
  }

  if (
    boardOrderResult.value.length > 0 &&
    (value.activeBoardId === null ||
      !hasOwnKey(value.boards, value.activeBoardId))
  ) {
    return invalid('activeBoardId must reference a saved board.');
  }

  return { ok: true, value: value as unknown as PersistedState };
}

function textTooLong(message: string): Result<never, SchemaError> {
  return { ok: false, error: { kind: 'text-too-long', message } };
}

/**
 * Checks the title and description limits the editor enforces. Imports must
 * pass it so one file cannot fill storage with text the app would never let
 * a user type. Data loaded from storage is not held to it: it was saved
 * before the limits existed and already fits, and rejecting it would hide
 * the user's boards behind "Start fresh".
 */
export function checkTextLimits(
  state: PersistedState,
): Result<PersistedState, SchemaError> {
  const titleLimit = `${formatCount(MAX_TITLE_LENGTH)} characters`;
  for (const boardId of state.boardOrder) {
    const board = state.boards[boardId];
    if (!board) {
      continue;
    }

    if (!isAcceptableTitle(board.title)) {
      return textTooLong(`A board title is longer than ${titleLimit}.`);
    }

    for (const column of Object.values(board.columns)) {
      if (!isAcceptableTitle(column.title)) {
        return textTooLong(`A column title is longer than ${titleLimit}.`);
      }
    }

    for (const card of Object.values(board.cards)) {
      if (!isAcceptableTitle(card.title)) {
        return textTooLong(`A card title is longer than ${titleLimit}.`);
      }

      if (!isAcceptableDescription(card.description)) {
        return textTooLong(
          `A card description is longer than ${formatCount(MAX_DESCRIPTION_LENGTH)} characters.`,
        );
      }
    }
  }

  return { ok: true, value: state };
}
