import { useCallback, useLayoutEffect, useState } from 'react';

type Theme = 'light' | 'dark';
const KEY = 'stubly.theme';

function initialTheme(): Theme {
  const saved = localStorage.getItem(KEY);
  if (saved === 'light' || saved === 'dark') return saved;
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

/**
 * Sets the theme class on <html> straight away. main.tsx calls this before React renders,
 * so every page (login included) starts in the right colours, with no light flash.
 */
export function applySavedTheme(): void {
  document.documentElement.classList.toggle('dark', initialTheme() === 'dark');
}

/** Light/dark theme: follows the system until the user picks one, then remembers it. */
export function useTheme() {
  const [theme, setTheme] = useState<Theme>(initialTheme);

  // A layout effect runs before paint, so a toggle never shows a frame in the old colours.
  useLayoutEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  const toggle = useCallback(() => {
    setTheme((current) => {
      const next = current === 'dark' ? 'light' : 'dark';
      localStorage.setItem(KEY, next);
      return next;
    });
  }, []);

  return { theme, toggle };
}
