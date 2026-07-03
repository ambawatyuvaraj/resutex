import { useMemo } from 'react';
import { diffLines } from 'diff';
import { X, Check } from 'lucide-react';
import { toast } from 'sonner';
import { useAiStore } from '../store/aiStore';
import { useEditorStore } from '../store/editorStore';

export function DiffReview() {
  const proposal = useAiStore((s) => s.proposal);
  const setProposal = useAiStore((s) => s.setProposal);
  const source = useEditorStore((s) => s.source);
  const applyTailored = useEditorStore((s) => s.applyTailored);

  const parts = useMemo(
    () => (proposal ? diffLines(source, proposal.source) : []),
    [proposal, source],
  );

  // The summary may be an itemised list of improvements ("- …" per line) or a
  // single sentence — render bullets as a checklist of suggested changes.
  const bullets = useMemo(() => {
    if (!proposal) return [];
    return proposal.summary
      .split('\n')
      .map((l) => l.replace(/^\s*[-•*]\s*/, '').trim())
      .filter(Boolean);
  }, [proposal]);

  if (!proposal) return null;
  const isList = bullets.length > 1;

  const accept = () => {
    applyTailored(proposal.source);
    setProposal(null);
    toast.success('Changes applied');
  };
  const reject = () => setProposal(null);

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4 backdrop-blur-sm"
      onClick={reject}
    >
      <div
        className="flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex items-start justify-between gap-4 border-b border-line px-6 py-4">
          <div className="min-w-0">
            <h2 className="font-display text-xl tracking-tight">Review changes</h2>
            {isList ? (
              <>
                <p className="mt-1 text-xs font-medium uppercase tracking-wide text-ink-soft">
                  Suggested improvements
                </p>
                <ul className="mt-1 space-y-1">
                  {bullets.map((b, i) => (
                    <li key={i} className="flex gap-2 text-sm text-ink">
                      <Check className="mt-0.5 size-3.5 shrink-0 text-accent" />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p className="mt-0.5 text-sm text-ink-soft">{proposal.summary}</p>
            )}
          </div>
          <button
            type="button"
            onClick={reject}
            aria-label="Close"
            className="grid size-8 shrink-0 place-items-center rounded-md text-ink-soft hover:bg-paper hover:text-ink"
          >
            <X className="size-4" />
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-auto bg-paper p-4 font-mono text-xs leading-relaxed">
          {parts.map((part, i) => {
            const lines = part.value.replace(/\n$/, '').split('\n');
            const tone = part.added
              ? { bg: 'color-mix(in oklch, var(--ok) 14%, transparent)', sign: '+', color: 'var(--ok)' }
              : part.removed
                ? { bg: 'color-mix(in oklch, var(--err) 12%, transparent)', sign: '−', color: 'var(--err)' }
                : { bg: 'transparent', sign: ' ', color: 'var(--ink-soft)' };
            return (
              <div key={i} style={{ background: tone.bg }}>
                {lines.map((line, j) => (
                  <div key={j} className="flex whitespace-pre-wrap">
                    <span className="select-none pr-3" style={{ color: tone.color }}>
                      {tone.sign}
                    </span>
                    <span className="flex-1 text-ink">{line || ' '}</span>
                  </div>
                ))}
              </div>
            );
          })}
        </div>

        <footer className="flex justify-end gap-2 border-t border-line px-6 py-4">
          <button
            type="button"
            onClick={reject}
            className="rounded-lg px-4 py-2 text-sm text-ink-soft hover:text-ink"
          >
            Reject
          </button>
          <button
            type="button"
            onClick={accept}
            className="flex items-center gap-1.5 rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white hover:opacity-90"
          >
            <Check className="size-4" /> Accept changes
          </button>
        </footer>
      </div>
    </div>
  );
}
