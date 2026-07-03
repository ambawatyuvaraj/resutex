import { create } from 'zustand';

export type Theme = 'light' | 'dark' | 'system';

function prefersDark(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches;
}

/** localStorage key scoped to a user (or 'guest' on the sign-in screen). */
function keyFor(scopeId: string): string {
  return `resutex-theme:${scopeId}`;
}

function read(scopeId: string): Theme | null {
  try {
    const v = localStorage.getItem(keyFor(scopeId));
    return v === 'light' || v === 'dark' || v === 'system' ? v : null;
  } catch {
    return null;
  }
}

interface ThemeState {
  theme: Theme;
  /** Whose theme is loaded: a user id, or 'guest' before sign-in. */
  scopeId: string;
  setTheme: (theme: Theme) => void;
  toggle: () => void;
  /** Switch to a user's saved theme (or the guest theme). Call on login/logout. */
  loadForUser: (userId: string | null) => void;
}

// Theme is persisted PER USER (and per guest) so one account's choice never
// changes another account's theme on the same browser.
export const useThemeStore = create<ThemeState>((set, get) => ({
  theme: read('guest') ?? 'system',
  scopeId: 'guest',
  setTheme: (theme) => {
    set({ theme });
    try {
      localStorage.setItem(keyFor(get().scopeId), theme);
    } catch {
      /* ignore storage failures */
    }
  },
  toggle: () => {
    const current = get().theme;
    const isDark = current === 'dark' || (current === 'system' && prefersDark());
    get().setTheme(isDark ? 'light' : 'dark');
  },
  loadForUser: (userId) => {
    const scopeId = userId ?? 'guest';
    set({ scopeId, theme: read(scopeId) ?? 'system' });
  },
}));
