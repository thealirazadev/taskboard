import type { Result } from '../types/result';

/**
 * Longest board, column, or card title, counted after trimming. All board
 * data shares one localStorage entry of a few megabytes, so unbounded text
 * from a stray paste could fill it and make every later save fail.
 */
export const MAX_TITLE_LENGTH = 200;

/** Longest card description. */
export const MAX_DESCRIPTION_LENGTH = 10_000;

export function formatCount(count: number): string {
  return count.toLocaleString('en-US');
}

export function validateTitle(value: string): Result<string, string> {
  const title = value.trim();
  if (title.length === 0) {
    return { ok: false, error: 'Enter a title.' };
  }

  if (title.length > MAX_TITLE_LENGTH) {
    return {
      ok: false,
      error: `Keep the title to ${formatCount(MAX_TITLE_LENGTH)} characters or fewer.`,
    };
  }

  return { ok: true, value: title };
}

export function validateDescription(value: string): Result<string, string> {
  return value.length > MAX_DESCRIPTION_LENGTH
    ? {
        ok: false,
        error: `Keep the description to ${formatCount(MAX_DESCRIPTION_LENGTH)} characters or fewer.`,
      }
    : { ok: true, value };
}

/** True when a title is non-empty and within the limit once trimmed. */
export function isAcceptableTitle(value: string): boolean {
  return validateTitle(value).ok;
}

export function isAcceptableDescription(value: string): boolean {
  return value.length <= MAX_DESCRIPTION_LENGTH;
}
