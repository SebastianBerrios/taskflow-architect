/**
 * Light or dark. `public/theme.js` applies the saved choice (or the system one)
 * before the first paint; this module reads and toggles it afterwards.
 */
import { useSyncExternalStore } from 'react';

export type Theme = 'light' | 'dark';

const listeners = new Set<() => void>();

const current = (): Theme =>
  document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';

export function toggleTheme(): void {
  const next: Theme = current() === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  localStorage.setItem('taskflow.theme', next);
  listeners.forEach((listener) => listener());
}

export function useTheme(): Theme {
  return useSyncExternalStore((listener) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }, current);
}
