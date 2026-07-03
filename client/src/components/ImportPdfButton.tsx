import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Upload, Loader2, ChevronDown, FileText, Wand2 } from 'lucide-react';
import { toast } from 'sonner';
import type { ImportMode } from '@resutex/shared';
import { importPdf } from '../lib/api';
import { useEditorStore } from '../store/editorStore';

const MODES: { mode: ImportMode; label: string; hint: string; Icon: typeof FileText }[] = [
  {
    mode: 'clean',
    label: 'Clean professional style',
    hint: 'Recommended — fast, consistent, always fits the page. Same result on any AI model.',
    Icon: Wand2,
  },
  {
    mode: 'faithful',
    label: 'Match original design',
    hint: 'Reproduces your résumé’s exact look — needs a vision model (Gemini); text-only models vary run-to-run.',
    Icon: FileText,
  },
];

/** Upload a PDF résumé → server rebuilds it as LaTeX → load it into the editor. */
export function ImportPdfButton() {
  const inputRef = useRef<HTMLInputElement>(null);
  const modeRef = useRef<ImportMode>('faithful');
  const [importing, setImporting] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const applyTailored = useEditorStore((s) => s.applyTailored);

  // Close the menu on Escape, matching the command palette / dialogs.
  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  const pick = (mode: ImportMode) => {
    modeRef.current = mode;
    setMenuOpen(false);
    inputRef.current?.click();
  };

  const onFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.type !== 'application/pdf') {
      toast.error('Please choose a PDF file.');
      return;
    }

    const faithful = modeRef.current === 'faithful';
    setImporting(true);
    const toastId = toast.loading(
      faithful ? 'Reading your PDF and reproducing its design…' : 'Reading your PDF and rebuilding it in LaTeX…',
    );
    try {
      const res = await importPdf(file, modeRef.current);
      applyTailored(res.source);
      toast.success('Imported — review the editor and preview.', { id: toastId });
      if (!res.ok) {
        toast.warning('The rebuilt LaTeX has issues — check the problems panel.');
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Import failed', { id: toastId });
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="relative">
      <input ref={inputRef} type="file" accept="application/pdf" className="hidden" onChange={onFile} />
      <button
        type="button"
        onClick={() => setMenuOpen((o) => !o)}
        disabled={importing}
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        className="inline-flex items-center gap-1.5 rounded-md border border-line px-2.5 py-1 text-xs text-ink-soft transition-colors hover:bg-paper hover:text-ink disabled:opacity-60"
      >
        {importing ? <Loader2 className="size-3.5 animate-spin" /> : <Upload className="size-3.5" />}
        {importing ? 'Importing…' : 'Import PDF'}
        {!importing && <ChevronDown className="size-3 opacity-70" />}
      </button>

      {menuOpen && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setMenuOpen(false)} aria-hidden />
          <div
            role="menu"
            className="absolute right-0 z-50 mt-1.5 w-80 overflow-hidden rounded-lg border border-line bg-surface p-1 shadow-xl"
          >
            {MODES.map(({ mode, label, hint, Icon }) => (
              <button
                key={mode}
                type="button"
                role="menuitem"
                onClick={() => pick(mode)}
                className="flex w-full items-start gap-2.5 rounded-md px-2.5 py-2 text-left transition-colors hover:bg-paper"
              >
                <Icon className="mt-0.5 size-4 shrink-0 text-accent" />
                <span className="min-w-0">
                  <span className="block text-xs font-medium text-ink">{label}</span>
                  <span className="block text-[11px] leading-snug text-ink-soft">{hint}</span>
                </span>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
