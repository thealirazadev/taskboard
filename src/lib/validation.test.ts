import { describe, expect, it } from 'vitest';

import {
  isAcceptableDescription,
  isAcceptableTitle,
  MAX_DESCRIPTION_LENGTH,
  MAX_TITLE_LENGTH,
  validateDescription,
  validateTitle,
} from './validation';

describe('validateTitle', () => {
  it('trims and accepts a non-empty title', () => {
    expect(validateTitle('  Plan work  ')).toEqual({
      ok: true,
      value: 'Plan work',
    });
  });

  it('rejects empty and whitespace-only titles', () => {
    expect(validateTitle('')).toEqual({ ok: false, error: 'Enter a title.' });
    expect(validateTitle('   ')).toEqual({
      ok: false,
      error: 'Enter a title.',
    });
  });

  it('accepts a title at the limit and rejects one past it', () => {
    const atLimit = 'x'.repeat(MAX_TITLE_LENGTH);
    expect(validateTitle(atLimit)).toEqual({ ok: true, value: atLimit });
    expect(validateTitle('x'.repeat(MAX_TITLE_LENGTH + 1))).toEqual({
      ok: false,
      error: 'Keep the title to 200 characters or fewer.',
    });
  });

  it('measures the title after trimming', () => {
    const padded = `  ${'x'.repeat(MAX_TITLE_LENGTH)}  `;
    expect(validateTitle(padded)).toEqual({
      ok: true,
      value: 'x'.repeat(MAX_TITLE_LENGTH),
    });
    expect(isAcceptableTitle(padded)).toBe(true);
    expect(isAcceptableTitle('   ')).toBe(false);
  });
});

describe('validateDescription', () => {
  it('accepts empty and at-limit descriptions untouched', () => {
    expect(validateDescription('')).toEqual({ ok: true, value: '' });
    const atLimit = ' y'.repeat(MAX_DESCRIPTION_LENGTH / 2);
    expect(validateDescription(atLimit)).toEqual({ ok: true, value: atLimit });
    expect(isAcceptableDescription(atLimit)).toBe(true);
  });

  it('rejects a description past the limit', () => {
    const tooLong = 'y'.repeat(MAX_DESCRIPTION_LENGTH + 1);
    expect(validateDescription(tooLong)).toEqual({
      ok: false,
      error: 'Keep the description to 10,000 characters or fewer.',
    });
    expect(isAcceptableDescription(tooLong)).toBe(false);
  });
});
