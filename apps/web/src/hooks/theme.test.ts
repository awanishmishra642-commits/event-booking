import { afterEach, describe, expect, it } from 'vitest';
import { applySavedTheme } from './useTheme';

describe('applySavedTheme', () => {
  afterEach(() => document.documentElement.classList.remove('dark'));

  it('puts the saved dark theme on <html> before anything renders', () => {
    localStorage.setItem('stubly.theme', 'dark');
    applySavedTheme();
    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });

  it('leaves the light theme without the dark class', () => {
    document.documentElement.classList.add('dark');
    localStorage.setItem('stubly.theme', 'light');
    applySavedTheme();
    expect(document.documentElement.classList.contains('dark')).toBe(false);
  });
});
