import { create } from 'zustand';
import type { PublicUser } from '@resutex/shared';

type AuthStatus = 'loading' | 'authed' | 'anon';

interface AuthState {
  user: PublicUser | null;
  status: AuthStatus;
  /** An anonymous visitor chose to use the app without an account. */
  guestMode: boolean;
  /** A guest's current résumé source, to save into their account on sign-up/in. */
  pendingSource: string | null;
  setUser: (user: PublicUser | null) => void;
  startGuest: () => void;
  /** Leave guest mode for the sign-in screen, optionally carrying work over. */
  goToSignIn: (source?: string) => void;
  /** Read and clear any pending guest source (used once after sign-in). */
  consumePendingSource: () => string | null;
  isAdmin: () => boolean;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  status: 'loading',
  guestMode: false,
  pendingSource: null,
  setUser: (user) => set({ user, status: user ? 'authed' : 'anon', guestMode: false }),
  startGuest: () => set({ guestMode: true }),
  goToSignIn: (source) => set({ guestMode: false, pendingSource: source ?? null }),
  consumePendingSource: () => {
    const src = get().pendingSource;
    if (src) set({ pendingSource: null });
    return src;
  },
  isAdmin: () => get().user?.role === 'admin',
}));
