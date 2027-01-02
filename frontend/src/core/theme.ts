/**
 * Gece/Gündüz tema modu, 4'lü Butik Palet Stüdyosu ve mikro ses efekti yöneticisi.
 * localStorage ile anında uygulanır ve store üzerinden SQLite tercihlerine senkronize edilir.
 */

import type { ThemePalette } from '@/core/api';

export type ThemeMode = 'light' | 'dark';
export type { ThemePalette };

export interface BoutiquePaletteMeta {
  id: ThemePalette;
  name: string;
  subtitle: string;
  swatchesLight: readonly [string, string, string]; // [sidebar, yüzey, vurgu]
  swatchesDark: readonly [string, string, string];
}

export const BOUTIQUE_PALETTES: readonly BoutiquePaletteMeta[] = [
  {
    id: 'velvet_plum',
    name: 'Kadife Mürdüm & Altın',
    subtitle: 'Derin mürdüm kenarlık, inci-lila zemin ve şampanya altın ışıltısı',
    swatchesLight: ['#5B2358', '#FAF6FC', '#C9A25B'],
    swatchesDark: ['#3B1640', '#161124', '#E3C582'],
  },
  {
    id: 'powder_lilac',
    name: 'Pudra Lila & İnci',
    subtitle: 'Yumuşak lavanta kenarlık, süt beyazı pastel yüzey ve gümüş dokunuş',
    swatchesLight: ['#6B4E9B', '#F8F6FE', '#9C88E8'],
    swatchesDark: ['#4C3475', '#171429', '#C8C2EC'],
  },
  {
    id: 'berry_cream',
    name: 'Böğürtlen Pembe & Krem',
    subtitle: 'Sıcak vişne kenarlık, pembe-krem pudra zemin ve gül altın vurgular',
    swatchesLight: ['#8E2457', '#FDF6F8', '#D88FA8'],
    swatchesDark: ['#63163C', '#1D111A', '#E6B49B'],
  },
  {
    id: 'midnight_lavender',
    name: 'Gece Lavantası & Ay Gümüşü',
    subtitle: 'Gece mavisi-mor kenarlık, serin ay ışığı yüzeyi ve parlak gümüş',
    swatchesLight: ['#2B244D', '#F5F6FC', '#7A76D6'],
    swatchesDark: ['#1A1533', '#0F1022', '#D8DCF2'],
  },
] as const;

const THEME_STORAGE_KEY = 'personal_os_theme';
const PALETTE_STORAGE_KEY = 'resetos-palette';
const SOUND_STORAGE_KEY = 'resetos-sound-effects';

const VALID_PALETTES: ReadonlySet<string> = new Set(
  BOUTIQUE_PALETTES.map((p) => p.id)
);

export function isValidPalette(value: unknown): value is ThemePalette {
  return typeof value === 'string' && VALID_PALETTES.has(value);
}

export function getInitialTheme(): ThemeMode {
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'light' || saved === 'dark') {
      return saved;
    }
  } catch {
    // Kısıtlı depolama ortamında sistem tercihine düş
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
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Kritik değil
    }
  }
  return theme;
}

export function toggleTheme(current: ThemeMode): ThemeMode {
  const next: ThemeMode = current === 'dark' ? 'light' : 'dark';
  return applyTheme(next, true);
}

export function getInitialPalette(): ThemePalette {
  try {
    const saved = window.localStorage.getItem(PALETTE_STORAGE_KEY);
    if (isValidPalette(saved)) {
      return saved;
    }
  } catch {
    // Varsayılan palete düş
  }
  return 'velvet_plum';
}

export function applyPalette(
  palette: ThemePalette,
  persist = true
): ThemePalette {
  const safePalette: ThemePalette = isValidPalette(palette)
    ? palette
    : 'velvet_plum';
  document.documentElement.dataset.palette = safePalette;
  if (persist) {
    try {
      window.localStorage.setItem(PALETTE_STORAGE_KEY, safePalette);
    } catch {
      // Kritik değil
    }
  }
  return safePalette;
}

export function getInitialSoundEffects(): boolean {
  try {
    return window.localStorage.getItem(SOUND_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function applySoundEffects(enabled: boolean, persist = true): boolean {
  if (persist) {
    try {
      window.localStorage.setItem(SOUND_STORAGE_KEY, String(enabled));
    } catch {
      // Kritik değil
    }
  }
  return enabled;
}

export function watchSystemTheme(onChange: (theme: ThemeMode) => void): () => void {
  if (typeof window.matchMedia !== 'function') {
    return () => {};
  }

  const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
  const listener = (event: MediaQueryListEvent): void => {
    try {
      const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === 'light' || saved === 'dark') {
        return; // Kullanıcının açık seçimine saygı duy
      }
    } catch {
      // Sistem tercihini uygula
    }
    const next: ThemeMode = event.matches ? 'dark' : 'light';
    applyTheme(next, false);
    onChange(next);
  };

  mediaQuery.addEventListener('change', listener);
  return () => mediaQuery.removeEventListener('change', listener);
}
