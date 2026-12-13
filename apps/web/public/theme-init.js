/* global document, window */
// Runs in <head> before any CSS is applied, so the first paint is already in the saved
// theme (no light flash, no stale colours). Same rule as applySavedTheme() in useTheme.ts.
// A file rather than an inline script because the CSP only allows scripts from 'self'.
try {
  var saved = localStorage.getItem('stubly.theme');
  var dark =
    saved === 'dark' ||
    (saved !== 'light' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.classList.toggle('dark', dark);
} catch {
  // Storage blocked: main.tsx applies the theme instead.
}
