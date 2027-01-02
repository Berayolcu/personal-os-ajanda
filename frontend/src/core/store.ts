/**
 * Lightweight reactive global store for Personal OS.
 * Manages theme, active phase, selected date, shell UI flags, and hydrated API state.
 */

import {
  type HealthResponse,
  type OverviewResponse,
  type Phase,
  type UserPreferences,
  type WipeAllResponse,
  personalOsApi,
} from '@/core/api';
import {
  type ThemeMode,
  type ThemePalette,
  applyPalette,
  applySoundEffects,
  applyTheme,
  getInitialPalette,
  getInitialSoundEffects,
  getInitialTheme,
  isValidPalette,
  toggleTheme,
} from '@/core/theme';

const SIDEBAR_STORAGE_KEY = 'personal_os_sidebar_collapsed';
const FLEX_MODE_STORAGE_KEY = 'personal_os_flex_mode';

export function getTodayIsoDate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function shiftIsoDate(isoDate: string, deltaDays: number): string {
  const parts = isoDate.split('-').map(Number);
  const year = parts[0] ?? new Date().getFullYear();
  const month = (parts[1] ?? 1) - 1;
  const day = parts[2] ?? 1;
  const date = new Date(year, month, day + deltaDays);
  const nextYear = date.getFullYear();
  const nextMonth = String(date.getMonth() + 1).padStart(2, '0');
  const nextDay = String(date.getDate()).padStart(2, '0');
  return `${nextYear}-${nextMonth}-${nextDay}`;
}

export function formatTurkishDate(isoDate: string, includeWeekday = true): string {
  const parts = isoDate.split('-').map(Number);
  const year = parts[0] ?? new Date().getFullYear();
  const month = (parts[1] ?? 1) - 1;
  const day = parts[2] ?? 1;
  const date = new Date(year, month, day);
  return new Intl.DateTimeFormat('tr-TR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    ...(includeWeekday ? { weekday: 'long' } : {}),
  }).format(date);
}

export interface AppState {
  theme: ThemeMode;
  palette: ThemePalette;
  soundEffectsEnabled: boolean;
  flexMode: boolean;
  selectedDate: string;
  currentPath: string;
  sidebarCollapsed: boolean;
  mobileSidebarOpen: boolean;
  quickAddOpen: boolean;
  searchModalOpen: boolean;
  backendOnline: boolean | null;
  isLoadingOverview: boolean;
  health: HealthResponse | null;
  overview: OverviewResponse | null;
  activePhase: Phase | null;
  preferences: UserPreferences | null;
}

type Listener = (state: AppState, prevState: AppState) => void;

function readInitialSidebarCollapsed(): boolean {
  try {
    return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

function readInitialFlexMode(): boolean {
  try {
    return window.localStorage.getItem(FLEX_MODE_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

function applyFlexModeAttr(enabled: boolean): void {
  document.documentElement.setAttribute('data-flex-mode', enabled ? 'true' : 'false');
}

class ReactiveStore {
  private state: AppState;
  private listeners = new Set<Listener>();

  constructor(initialState: AppState) {
    this.state = initialState;
  }

  public getState(): AppState {
    return this.state;
  }

  public setState(patch: Partial<AppState>): void {
    const prev = this.state;
    const next: AppState = { ...prev, ...patch };
    this.state = next;
    for (const listener of this.listeners) {
      listener(next, prev);
    }
  }

  public subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }
}

const initialTheme = getInitialTheme();
applyTheme(initialTheme, false);
const initialPalette = getInitialPalette();
applyPalette(initialPalette, false);
const initialSoundEffects = getInitialSoundEffects();
const initialFlexMode = readInitialFlexMode();
applyFlexModeAttr(initialFlexMode);

export const store = new ReactiveStore({
  theme: initialTheme,
  palette: initialPalette,
  soundEffectsEnabled: initialSoundEffects,
  flexMode: initialFlexMode,
  selectedDate: getTodayIsoDate(),
  currentPath: '/dashboard',
  sidebarCollapsed: readInitialSidebarCollapsed(),
  mobileSidebarOpen: false,
  quickAddOpen: false,
  searchModalOpen: false,
  backendOnline: null,
  isLoadingOverview: false,
  health: null,
  overview: null,
  activePhase: null,
  preferences: null,
});

export const actions = {
  setTheme(theme: ThemeMode, persist = true): void {
    applyTheme(theme, persist);
    store.setState({ theme });
  },

  toggleTheme(): void {
    const next = toggleTheme(store.getState().theme);
    store.setState({ theme: next });
  },

  setPalette(palette: ThemePalette, syncServer = true): void {
    const safePalette = applyPalette(palette, true);
    const currentPrefs = store.getState().preferences;
    store.setState({
      palette: safePalette,
      preferences: currentPrefs
        ? { ...currentPrefs, theme_palette: safePalette }
        : currentPrefs,
    });
    if (syncServer && store.getState().backendOnline !== false) {
      void personalOsApi
        .updatePreferences({ theme_palette: safePalette })
        .then((prefs) => store.setState({ preferences: prefs }))
        .catch(() => {});
    }
  },

  setSoundEffectsEnabled(enabled: boolean, syncServer = true): void {
    applySoundEffects(enabled, true);
    const currentPrefs = store.getState().preferences;
    store.setState({
      soundEffectsEnabled: enabled,
      preferences: currentPrefs
        ? { ...currentPrefs, sound_effects_enabled: enabled }
        : currentPrefs,
    });
    if (syncServer && store.getState().backendOnline !== false) {
      void personalOsApi
        .updatePreferences({ sound_effects_enabled: enabled })
        .then((prefs) => store.setState({ preferences: prefs }))
        .catch(() => {});
    }
  },

  setFlexMode(enabled: boolean, syncServer = true): void {
    applyFlexModeAttr(enabled);
    try {
      window.localStorage.setItem(FLEX_MODE_STORAGE_KEY, String(enabled));
    } catch {
      // Non-fatal
    }
    store.setState({ flexMode: enabled });
    if (syncServer && store.getState().backendOnline) {
      void personalOsApi
        .updatePreferences({ flex_mode_enabled: enabled })
        .then((prefs) => store.setState({ preferences: prefs }))
        .catch(() => {});
    }
  },

  toggleFlexMode(): boolean {
    const next = !store.getState().flexMode;
    actions.setFlexMode(next, true);
    return next;
  },

  setCurrentPath(path: string): void {
    store.setState({ currentPath: path, mobileSidebarOpen: false });
  },

  toggleSidebarCollapsed(): void {
    const next = !store.getState().sidebarCollapsed;
    try {
      window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next));
    } catch {
      // Non-fatal
    }
    store.setState({ sidebarCollapsed: next });
  },

  setMobileSidebarOpen(open: boolean): void {
    store.setState({ mobileSidebarOpen: open });
  },

  setQuickAddOpen(open: boolean): void {
    store.setState({
      quickAddOpen: open,
      ...(open ? { searchModalOpen: false } : {}),
    });
  },

  setSearchModalOpen(open: boolean): void {
    store.setState({
      searchModalOpen: open,
      ...(open ? { quickAddOpen: false } : {}),
    });
  },

  async setSelectedDate(isoDate: string): Promise<void> {
    if (!isoDate) return;
    store.setState({ selectedDate: isoDate });
    await actions.refreshOverview();
  },

  async shiftSelectedDate(deltaDays: number): Promise<void> {
    const nextDate = shiftIsoDate(store.getState().selectedDate, deltaDays);
    await actions.setSelectedDate(nextDate);
  },

  async refreshOverview(): Promise<boolean> {
    const targetDate = store.getState().selectedDate;
    store.setState({ isLoadingOverview: true });
    try {
      const [health, overview] = await Promise.all([
        personalOsApi.getHealth(),
        personalOsApi.getOverview(targetDate),
      ]);
      const serverPrefs = overview.preferences;
      const syncedPalette =
        serverPrefs && isValidPalette(serverPrefs.theme_palette)
          ? applyPalette(serverPrefs.theme_palette, true)
          : store.getState().palette;
      const syncedSound =
        serverPrefs !== null && serverPrefs !== undefined
          ? applySoundEffects(Boolean(serverPrefs.sound_effects_enabled), true)
          : store.getState().soundEffectsEnabled;

      store.setState({
        backendOnline: health.database_ok,
        health,
        overview,
        activePhase: overview.active_phase,
        preferences: serverPrefs,
        palette: syncedPalette,
        soundEffectsEnabled: syncedSound,
        isLoadingOverview: false,
      });
      return true;
    } catch {
      store.setState({
        backendOnline: false,
        isLoadingOverview: false,
      });
      return false;
    }
  },

  async switchActivePhase(phaseId: number): Promise<Phase | null> {
    const activated = await personalOsApi.activatePhase(phaseId);
    await actions.refreshOverview();
    return activated;
  },

  async seedStarterData(force = false): Promise<string> {
    const result = await personalOsApi.seedDatabase(force);
    await actions.refreshOverview();
    return result.message;
  },

  async wipeAllData(confirmationText: string): Promise<WipeAllResponse> {
    const result = await personalOsApi.wipeAllData({
      confirm: true,
      confirmation_text: confirmationText,
    });
    actions.setFlexMode(false, false);
    const resetPalette = applyPalette(result.preferences.theme_palette, true);
    const resetSound = applySoundEffects(
      Boolean(result.preferences.sound_effects_enabled),
      true
    );
    store.setState({
      selectedDate: getTodayIsoDate(),
      activePhase: null,
      preferences: result.preferences,
      palette: resetPalette,
      soundEffectsEnabled: resetSound,
    });
    await actions.refreshOverview();
    return result;
  },

  async toggleTask(taskId: number): Promise<void> {
    await personalOsApi.toggleTask(taskId);
    await actions.refreshOverview();
  },

  async toggleHabit(habitId: number): Promise<void> {
    const targetDate = store.getState().selectedDate;
    await personalOsApi.toggleHabit(habitId, targetDate);
    await actions.refreshOverview();
  },

  async incrementWater(deltaMl = 250): Promise<number> {
    const targetDate = store.getState().selectedDate;
    const response = await personalOsApi.addWater(targetDate, deltaMl);
    await actions.refreshOverview();
    return response.water_ml;
  },
};
