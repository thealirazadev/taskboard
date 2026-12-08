import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { THEME_STORAGE_KEY } from '../../storage/constants';
import { removeStorage } from '../../storage/localStorageDriver';
import { ThemeToggle } from './ThemeToggle';

vi.mock('../../lib/logger', () => ({
  logger: { warn: vi.fn(), error: vi.fn() },
}));

/** A controllable `(prefers-color-scheme: dark)` media query. */
function installSystemTheme(initiallyDark: boolean) {
  const listeners = new Set<() => void>();
  const query = {
    matches: initiallyDark,
    media: '(prefers-color-scheme: dark)',
    addEventListener: (_type: string, listener: () => void) => {
      listeners.add(listener);
    },
    removeEventListener: (_type: string, listener: () => void) => {
      listeners.delete(listener);
    },
  };
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => query),
  );
  return {
    setDark(dark: boolean) {
      query.matches = dark;
      act(() => {
        for (const listener of listeners) listener();
      });
    },
    listenerCount: () => listeners.size,
  };
}

beforeEach(() => {
  removeStorage(THEME_STORAGE_KEY);
  document.documentElement.classList.remove('light', 'dark');
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('ThemeToggle', () => {
  it('names the button with the theme text it shows', () => {
    // Speech-input users say what they see ("click Light"), so the visible
    // text has to be part of the accessible name (WCAG 2.5.3).
    installSystemTheme(false);
    render(<ThemeToggle />);

    const button = screen.getByRole('button', {
      name: 'Light theme, switch to dark theme',
    });
    expect(button).toHaveTextContent('Light');
  });

  it('follows a system theme change while no choice is saved', () => {
    const system = installSystemTheme(false);
    render(<ThemeToggle />);
    expect(screen.getByRole('button')).toHaveTextContent('Light');

    system.setDark(true);

    expect(
      screen.getByRole('button', {
        name: 'Dark theme, switch to light theme',
      }),
    ).toHaveTextContent('Dark');
  });

  it('keeps a saved choice when the system theme changes', async () => {
    const user = userEvent.setup();
    const system = installSystemTheme(false);
    render(<ThemeToggle />);

    await user.click(screen.getByRole('button'));
    expect(screen.getByRole('button')).toHaveTextContent('Dark');

    system.setDark(false);
    expect(screen.getByRole('button')).toHaveTextContent('Dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });

  it('stops listening once unmounted', () => {
    const system = installSystemTheme(false);
    const { unmount } = render(<ThemeToggle />);
    expect(system.listenerCount()).toBe(1);

    unmount();
    expect(system.listenerCount()).toBe(0);
  });
});
