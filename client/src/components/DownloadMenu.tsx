import { useEffect, useState } from 'react';
import { Download, FileDown, FileCode2, Loader2, ChevronDown } from 'lucide-react';
import { toast } from 'sonner';
import { downloadLatex, downloadPdfBytes } from '../lib/download';

/**
 * Download dropdown offering the compiled PDF and the LaTeX source.
 * - `button` variant: a labelled toolbar control (editor header).
 * - `icon` variant: a compact icon button (dashboard cards).
 *
 * `getPdf` is async so callers can either return already-compiled bytes
 * (editor) or compile on demand (dashboard).
 */
export function DownloadMenu({
  title,
  getTex,
  getPdf,
  variant = 'button',
}: {
  title: string;
  getTex: () => string;
  getPdf: () => Promise<Uint8Array | null>;
  variant?: 'button' | 'icon';
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const onPdf = async () => {
    setOpen(false);
    setBusy(true);
    try {
      const bytes = await getPdf();
      if (!bytes) {
        toast.error('No PDF yet — fix any compile errors and try again.');
        return;
      }
      downloadPdfBytes(title, bytes);
      toast.success('Downloaded PDF');
    } catch {
      toast.error('Could not prepare the PDF.');
    } finally {
      setBusy(false);
    }
  };

  const onTex = () => {
    setOpen(false);
    downloadLatex(title, getTex());
    toast.success('Downloaded .tex');
  };

  return (
    <div className="relative">
      {variant === 'icon' ? (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setOpen((o) => !o);
          }}
          aria-label="Download"
          title="Download this résumé"
          className="grid size-7 place-items-center rounded-md text-ink-soft transition-colors hover:bg-paper hover:text-ink"
        >
          {busy ? <Loader2 className="size-3.5 animate-spin" /> : <Download className="size-3.5" />}
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          title="Download your résumé"
          aria-haspopup="menu"
          className="inline-flex items-center gap-1.5 rounded-md bg-accent px-3 py-1.5 text-xs font-medium text-white transition-opacity hover:opacity-90"
        >
          {busy ? <Loader2 className="size-3.5 animate-spin" /> : <Download className="size-3.5" />}
          Download
          <ChevronDown className="size-3 opacity-80" />
        </button>
      )}

      {open && (
        <>
          <div
            className="fixed inset-0 z-40"
            onClick={(e) => {
              e.stopPropagation();
              setOpen(false);
            }}
            aria-hidden
          />
          <div
            role="menu"
            className="absolute right-0 z-50 mt-1.5 w-60 overflow-hidden rounded-lg border border-line bg-surface p-1 shadow-xl"
          >
            <button
              type="button"
              role="menuitem"
              onClick={onPdf}
              className="flex w-full items-start gap-2.5 rounded-md px-3 py-2 text-left transition-colors hover:bg-paper"
            >
              <FileDown className="mt-0.5 size-4 shrink-0 text-accent" />
              <span>
                <span className="block text-sm font-medium text-ink">PDF</span>
                <span className="block text-[11px] text-ink-soft">Ready to send to employers</span>
              </span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={onTex}
              className="flex w-full items-start gap-2.5 rounded-md px-3 py-2 text-left transition-colors hover:bg-paper"
            >
              <FileCode2 className="mt-0.5 size-4 shrink-0 text-accent" />
              <span>
                <span className="block text-sm font-medium text-ink">LaTeX source (.tex)</span>
                <span className="block text-[11px] text-ink-soft">Edit anywhere or back up</span>
              </span>
            </button>
          </div>
        </>
      )}
    </div>
  );
}
