import { useEffect, type ReactNode } from 'react';
import { Command } from 'cmdk';
import { Sun, Settings as SettingsIcon, Gauge, Sparkles, LayoutGrid } from 'lucide-react';
import { useUiStore } from '../store/uiStore';
import { useThemeStore } from '../store/themeStore';
import { useAiStore } from '../store/aiStore';
import { useRunAts } from '../hooks/useRunAts';

function Item({ icon, label, onSelect }: { icon: ReactNode; label: string; onSelect: () => void }) {
  return (
    <Command.Item
      onSelect={onSelect}
      className="flex cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-ink aria-selected:bg-accent-soft"
    >
      <span className="text-ink-soft">{icon}</span>
      {label}
    </Command.Item>
  );
}

export function CommandPalette() {
  const open = useUiStore((s) => s.commandOpen);
  const setOpen = useUiStore((s) => s.setCommandOpen);
  const view = useUiStore((s) => s.view);
  const openSettings = useUiStore((s) => s.openSettings);
  const goToDashboard = useUiStore((s) => s.goToDashboard);
  const toggleTheme = useThemeStore((s) => s.toggle);
  const setDockOpen = useAiStore((s) => s.setDockOpen);
  const runAts = useRunAts();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen(!useUiStore.getState().commandOpen);
      } else if (e.key === 'Escape' && useUiStore.getState().commandOpen) {
        setOpen(false);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [setOpen]);

  if (!open) return null;

  const run = (fn: () => void) => {
    setOpen(false);
    fn();
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex justify-center bg-black/40 p-4 pt-[18vh] backdrop-blur-sm"
      onClick={() => setOpen(false)}
    >
      <Command
        label="Command palette"
        className="h-fit w-full max-w-lg overflow-hidden rounded-xl border border-line bg-surface shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <Command.Input
          autoFocus
          placeholder="Type a command…"
          className="w-full border-b border-line bg-transparent px-4 py-3 text-sm text-ink outline-none placeholder:text-ink-soft"
        />
        <Command.List className="max-h-80 overflow-auto p-2">
          <Command.Empty className="px-3 py-6 text-center text-sm text-ink-soft">
            No commands found.
          </Command.Empty>
          {view === 'editor' && (
            <>
              <Item icon={<Gauge className="size-4" />} label="Run ATS check" onSelect={() => run(() => runAts())} />
              <Item
                icon={<Sparkles className="size-4" />}
                label="Tailor with AI"
                onSelect={() => run(() => setDockOpen(true))}
              />
            </>
          )}
          <Item icon={<SettingsIcon className="size-4" />} label="Open settings" onSelect={() => run(openSettings)} />
          <Item icon={<Sun className="size-4" />} label="Toggle theme" onSelect={() => run(toggleTheme)} />
          {view === 'editor' && (
            <Item
              icon={<LayoutGrid className="size-4" />}
              label="Back to résumés"
              onSelect={() => run(goToDashboard)}
            />
          )}
        </Command.List>
      </Command>
    </div>
  );
}
