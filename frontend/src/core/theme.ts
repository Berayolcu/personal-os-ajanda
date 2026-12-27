/**
 * Dark / Light theme manager with localStorage persistence and system preference fallback.
 */

export type ThemeMode = 'light' | 'dark';

const STORAGE_KEY = 'personal_os_theme';

export function getInitialTheme(): ThemeMode {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === 'light' || saved === 'dark') {
      return saved;
    }
  } catch {
    // Ignore storage access errors in restricted browsing contexts
  }

  const prefersDark =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches;
  return prefersDark ? 'dark' : 'light';
}

export function applyTheme(theme: ThemeMode, persist = true): ThemeMode {
  document.documentElement.setAttribute('data-theme', theme);
  if (persist) {
    try {
      window.localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      // Non-fatal
    }
  }
  return theme;
}

export function toggleTheme(current: ThemeMode): ThemeMode {
  const next: ThemeMode = current === 'dark' ? 'light' : 'dark';
  return applyTheme(next, true);
}

export function watchSystemTheme(onChange: (theme: ThemeMode) => void): () => void {
  if (typeof window.matchMedia !== 'function') {
    return () => {};
  }

  const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
  const listener = (event: MediaQueryListEvent): void => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === 'light' || saved === 'dark') {
        return; // Respect explicit user preference
      }
    } catch {
      // Fall through to system preference
    }
    const next: ThemeMode = event.matches ? 'dark' : 'light';
    applyTheme(next, false);
    onChange(next);
  };

  mediaQuery.addEventListener('change', listener);
  return () => mediaQuery.removeEventListener('change', listener);
}
