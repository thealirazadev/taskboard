import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';

import { logger } from '../lib/logger';
import { THEME_STORAGE_KEY } from '../storage/constants';
import { readStorage, writeStorage } from '../storage/localStorageDriver';

export type Theme = 'light' | 'dark';

function isTheme(value: string | null): value is Theme {
  return value === 'light' || value === 'dark';
}

const DARK_QUERY = '(prefers-color-scheme: dark)';

function canQuerySystemTheme(): boolean {
  return (
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
  );
}

function systemTheme(): Theme {
  return canQuerySystemTheme() && window.matchMedia(DARK_QUERY).matches
    ? 'dark'
    : 'light';
}

// The CSS media query restyles the page the moment the OS theme changes, so
// the toggle has to re-read it too or its label goes stale.
function subscribeToSystemTheme(onChange: () => void): () => void {
  if (!canQuerySystemTheme()) {
    return () => {};
  }

  const query = window.matchMedia(DARK_QUERY);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

function serverSystemTheme(): Theme {
  return 'light';
}

function readStoredTheme(): Theme | null {
  const result = readStorage(THEME_STORAGE_KEY);
  return result.ok && isTheme(result.value) ? result.value : null;
}

export interface UseThemeResult {
  theme: Theme;
  toggleTheme: () => void;
}

/**
 * Theme follows the OS preference through a CSS media query until the user
 * makes an explicit choice; that choice is then persisted and applied as a
 * class on the document root, overriding the media query.
 */
export function useTheme(): UseThemeResult {
  const [override, setOverride] = useState<Theme | null>(readStoredTheme);
  const system = useSyncExternalStore(
    subscribeToSystemTheme,
    systemTheme,
    serverSystemTheme,
  );

  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove('light', 'dark');
    if (override) {
      root.classList.add(override);
    }
  }, [override]);

  const toggleTheme = useCallback(() => {
    setOverride((current) => {
      const effective = current ?? systemTheme();
      const next: Theme = effective === 'dark' ? 'light' : 'dark';
      const result = writeStorage(THEME_STORAGE_KEY, next);
      if (!result.ok) {
        logger.warn('Theme preference could not be saved.', {
          error: result.error,
        });
      }
      return next;
    });
  }, []);

  return { theme: override ?? system, toggleTheme };
}
