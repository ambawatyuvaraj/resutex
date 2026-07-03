import { useEffect } from 'react';
import { Loader2 } from 'lucide-react';
import { Toaster } from 'sonner';
import { useUiStore } from './store/uiStore';
import { useThemeStore } from './store/themeStore';
import { useAuthStore } from './store/authStore';
import { getMe, createResume } from './lib/api';
import { useApplyTheme } from './hooks/useApplyTheme';
import { Dashboard } from './dashboard/Dashboard';
import { Shell } from './app/Shell';
import { SettingsDialog } from './settings/SettingsDialog';
import { CommandPalette } from './components/CommandPalette';
import { AuthPage } from './auth/AuthPage';

export function App() {
  useApplyTheme();
  const view = useUiStore((s) => s.view);
  const theme = useThemeStore((s) => s.theme);
  const loadThemeForUser = useThemeStore((s) => s.loadForUser);
  const status = useAuthStore((s) => s.status);
  const user = useAuthStore((s) => s.user);
  const guestMode = useAuthStore((s) => s.guestMode);
  const setUser = useAuthStore((s) => s.setUser);

  // Restore the session on load.
  useEffect(() => {
    getMe()
      .then(setUser)
      .catch(() => setUser(null));
  }, [setUser]);

  // Load each user's own theme on login/logout so it never leaks between accounts.
  useEffect(() => {
    loadThemeForUser(user?.id ?? null);
  }, [user?.id, loadThemeForUser]);

  // After a guest signs in/up, save the work they were drafting into their account.
  useEffect(() => {
    if (status !== 'authed') return;
    const src = useAuthStore.getState().consumePendingSource();
    if (!src) return;
    createResume({ latexSource: src })
      .then((r) => useUiStore.getState().openResume({ id: r.id, title: r.title, latexSource: src }))
      .catch(() => {
        /* couldn't save the draft — the user can paste it again */
      });
  }, [status]);

  if (status === 'loading') {
    return (
      <div className="grid min-h-screen place-items-center bg-paper">
        <Loader2 className="size-6 animate-spin text-ink-soft" />
      </div>
    );
  }

  // Anonymous + hasn't chosen guest mode → the landing / sign-in page.
  if (status === 'anon' && !guestMode) {
    return (
      <>
        <AuthPage />
        <Toaster position="bottom-right" theme={theme} richColors closeButton />
      </>
    );
  }

  // Authenticated → dashboard or editor; guest → always the editor.
  const showDashboard = status === 'authed' && view === 'dashboard';
  return (
    <>
      {showDashboard ? <Dashboard /> : <Shell />}
      <SettingsDialog />
      <CommandPalette />
      <Toaster position="bottom-right" theme={theme} richColors closeButton />
    </>
  );
}
