import { useEffect, useState } from 'react';
import { LogOut, ShieldCheck } from 'lucide-react';
import { signOut } from '../lib/api';
import { useAuthStore } from '../store/authStore';

/** Account chip + dropdown (identity, admin badge, sign out) for the headers. */
export function UserMenu() {
  const user = useAuthStore((s) => s.user);
  const setUser = useAuthStore((s) => s.setUser);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  if (!user) return null;

  const logout = async () => {
    setOpen(false);
    try {
      await signOut();
    } finally {
      setUser(null);
      // Full reload drops ALL in-memory state (react-query cache, editor/AI/UI
      // stores) so the next account starts clean and never sees prior data.
      // The per-user theme is kept (it lives in localStorage, scoped per user).
      window.location.reload();
    }
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label="Account"
        aria-haspopup="menu"
        className="grid size-8 place-items-center rounded-full border border-line text-[11px] font-semibold uppercase text-ink-soft transition-colors hover:text-ink"
      >
        {user.username.slice(0, 2)}
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} aria-hidden />
          <div
            role="menu"
            className="absolute right-0 z-50 mt-1.5 w-56 overflow-hidden rounded-lg border border-line bg-surface p-1 shadow-xl"
          >
            <div className="px-3 py-2">
              <p className="truncate text-sm font-medium text-ink">{user.username}</p>
              <p className="truncate text-xs text-ink-soft">{user.email}</p>
              {user.role === 'admin' && (
                <span className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-accent-soft px-1.5 py-0.5 text-[10px] font-medium text-accent">
                  <ShieldCheck className="size-3" /> Admin
                </span>
              )}
            </div>
            <div className="my-1 h-px bg-line" />
            <button
              type="button"
              role="menuitem"
              onClick={logout}
              className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm text-ink transition-colors hover:bg-paper"
            >
              <LogOut className="size-4 text-ink-soft" /> Sign out
            </button>
          </div>
        </>
      )}
    </div>
  );
}
