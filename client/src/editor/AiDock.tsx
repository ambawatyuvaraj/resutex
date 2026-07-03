import { ChevronUp, ChevronDown, Sparkles, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import type { LengthTarget } from '@resutex/shared';
import { useAiStore } from '../store/aiStore';
import { useEditorStore } from '../store/editorStore';
import { tailorResume } from '../lib/api';

const LENGTHS: { value: LengthTarget; label: string }[] = [
  { value: 'match', label: 'Match length' },
  { value: 'one-page', label: '1 page' },
  { value: 'two-pages', label: '2 pages' },
  { value: 'condense', label: 'Condense' },
];

export function AiDock() {
  const open = useAiStore((s) => s.dockOpen);
  const setOpen = useAiStore((s) => s.setDockOpen);
  const jd = useAiStore((s) => s.jobDescription);
  const setJd = useAiStore((s) => s.setJobDescription);
  const instructions = useAiStore((s) => s.instructions);
  const setInstructions = useAiStore((s) => s.setInstructions);
  const lengthTarget = useAiStore((s) => s.lengthTarget);
  const setLengthTarget = useAiStore((s) => s.setLengthTarget);
  const applyMode = useAiStore((s) => s.applyMode);
  const setApplyMode = useAiStore((s) => s.setApplyMode);
  const status = useAiStore((s) => s.status);
  const setStatus = useAiStore((s) => s.setStatus);
  const setProposal = useAiStore((s) => s.setProposal);

  const source = useEditorStore((s) => s.source);
  const currentPages = useEditorStore((s) => s.pages);
  const applyTailored = useEditorStore((s) => s.applyTailored);
  const undo = useEditorStore((s) => s.undo);

  const onTailor = async () => {
    setStatus('tailoring');
    try {
      const res = await tailorResume({ source, jobDescription: jd, instructions, lengthTarget, currentPages });
      if (applyMode === 'auto') {
        applyTailored(res.source);
        // The summary can be a multi-line itemised list; keep the toast concise.
        const count = res.summary.split('\n').filter((l) => /^\s*[-•*]/.test(l)).length;
        const msg = count > 0 ? `Applied ${count} improvement${count === 1 ? '' : 's'}` : 'Résumé tailored';
        toast.success(msg, { action: { label: 'Undo', onClick: () => undo() } });
      } else {
        setProposal({ source: res.source, summary: res.summary });
      }
      if (!res.ok) {
        toast.warning('The result has LaTeX issues — check the problems panel.');
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Tailoring failed');
    } finally {
      setStatus('idle');
    }
  };

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex h-9 shrink-0 items-center justify-between border-t border-line bg-surface px-3 text-xs text-ink-soft transition-colors hover:text-ink"
      >
        <span className="flex items-center gap-1.5 font-medium">
          <Sparkles className="size-3.5 text-accent" /> Job Description &amp; AI
        </span>
        <ChevronUp className="size-3.5" />
      </button>
    );
  }

  return (
    <div className="flex max-h-[48%] shrink-0 flex-col border-t border-line bg-surface">
      <button
        type="button"
        onClick={() => setOpen(false)}
        className="flex h-9 shrink-0 items-center justify-between px-3 text-xs text-ink transition-colors hover:text-ink"
      >
        <span className="flex items-center gap-1.5 font-medium">
          <Sparkles className="size-3.5 text-accent" /> Job Description &amp; AI
        </span>
        <ChevronDown className="size-3.5 text-ink-soft" />
      </button>

      <div className="min-h-0 flex-1 space-y-2.5 overflow-auto px-3 pb-3">
        <textarea
          value={jd}
          onChange={(e) => setJd(e.target.value)}
          placeholder="Paste the job description here…"
          rows={4}
          className="w-full resize-none rounded-lg border border-line bg-[var(--editor-bg)] px-3 py-2 text-sm outline-none focus:border-accent"
        />
        <input
          value={instructions}
          onChange={(e) => setInstructions(e.target.value)}
          placeholder="Optional instructions — e.g. emphasise leadership, add metrics"
          className="w-full rounded-lg border border-line bg-[var(--editor-bg)] px-3 py-2 text-sm outline-none focus:border-accent"
        />
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={lengthTarget}
            onChange={(e) => setLengthTarget(e.target.value as LengthTarget)}
            className="rounded-lg border border-line bg-[var(--editor-bg)] px-2 py-1.5 text-xs outline-none focus:border-accent"
          >
            {LENGTHS.map((l) => (
              <option key={l.value} value={l.value}>
                {l.label}
              </option>
            ))}
          </select>
          <div className="inline-flex rounded-lg border border-line p-0.5 text-xs">
            {(['review', 'auto'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setApplyMode(m)}
                className={`rounded-md px-2.5 py-1 capitalize transition-colors ${
                  applyMode === m ? 'bg-accent text-white' : 'text-ink-soft hover:text-ink'
                }`}
              >
                {m === 'auto' ? 'Auto-apply' : 'Review'}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="shrink-0 border-t border-line p-2.5">
        <button
          type="button"
          onClick={onTailor}
          disabled={status === 'tailoring' || !jd.trim()}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-accent px-3 py-2 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50"
        >
          {status === 'tailoring' ? (
            <>
              <Loader2 className="size-4 animate-spin" /> Tailoring…
            </>
          ) : (
            <>
              <Sparkles className="size-4" /> Tailor with AI
            </>
          )}
        </button>
      </div>
    </div>
  );
}
