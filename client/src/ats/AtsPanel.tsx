import { useState } from 'react';
import { X, CheckCircle2, AlertTriangle, XCircle, Sparkles, Loader2, RotateCw } from 'lucide-react';
import { toast } from 'sonner';
import type { AtsStatus } from '@resutex/shared';
import { useAtsStore } from '../store/atsStore';
import { useAiStore } from '../store/aiStore';
import { useEditorStore } from '../store/editorStore';
import { useRunAts } from '../hooks/useRunAts';
import { tailorResume } from '../lib/api';
import { AtsGauge } from './AtsGauge';

function StatusIcon({ status }: { status: AtsStatus }) {
  if (status === 'pass') return <CheckCircle2 className="size-4 shrink-0" style={{ color: 'var(--ok)' }} />;
  if (status === 'warn') return <AlertTriangle className="size-4 shrink-0" style={{ color: 'var(--warn)' }} />;
  return <XCircle className="size-4 shrink-0" style={{ color: 'var(--err)' }} />;
}

function dimColor(score: number): string {
  if (score >= 80) return 'var(--ok)';
  if (score >= 60) return 'var(--warn)';
  return 'var(--err)';
}

export function AtsPanel() {
  const open = useAtsStore((s) => s.panelOpen);
  const setOpen = useAtsStore((s) => s.setPanelOpen);
  const result = useAtsStore((s) => s.result);
  const status = useAtsStore((s) => s.status);
  const runAts = useRunAts();

  const setProposal = useAiStore((s) => s.setProposal);
  const source = useEditorStore((s) => s.source);
  const currentPages = useEditorStore((s) => s.pages);
  const jobDescription = useAiStore((s) => s.jobDescription);

  const [improving, setImproving] = useState(false);

  const improveWithAi = async () => {
    if (!result || improving) return;
    const failing = result.dimensions
      .flatMap((d) => d.checks)
      .filter((c) => c.status !== 'pass')
      .map((c) => `- ${c.label}: ${c.detail}`);
    const kw = result.missingKeywords.slice(0, 12);
    const instructions = [
      'Improve this résumé for ATS parsing and keyword match.',
      kw.length ? `Where genuinely true for the candidate, incorporate these missing keywords: ${kw.join(', ')}.` : '',
      failing.length ? `Address these issues:\n${failing.join('\n')}` : '',
      'Do not invent experience.',
    ]
      .filter(Boolean)
      .join('\n');

    setImproving(true);
    // A persistent toast (kept until success/failure) so the long AI call clearly
    // reads as in-progress rather than "nothing happened".
    const toastId = toast.loading('Improving your résumé with AI… this can take ~30s.');
    try {
      const res = await tailorResume({
        source,
        jobDescription: jobDescription.trim() || undefined,
        instructions,
        lengthTarget: 'match',
        currentPages,
      });
      setProposal({ source: res.source, summary: res.summary });
      setOpen(false);
      toast.success('Review the suggested improvements.', { id: toastId });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not improve résumé', { id: toastId });
    } finally {
      setImproving(false);
    }
  };

  return (
    <div
      className={`fixed inset-y-0 right-0 z-40 w-[min(420px,90vw)] transform border-l border-line bg-surface shadow-2xl transition-transform duration-300 ${
        open ? 'translate-x-0' : 'pointer-events-none translate-x-full'
      }`}
    >
      <div className="flex h-12 items-center justify-between border-b border-line px-4">
        <h2 className="font-display text-lg tracking-tight">ATS score</h2>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => runAts()}
            disabled={status === 'running'}
            aria-label="Re-run ATS check"
            className="grid size-8 place-items-center rounded-md text-ink-soft hover:bg-paper hover:text-ink disabled:opacity-50"
          >
            {status === 'running' ? <Loader2 className="size-4 animate-spin" /> : <RotateCw className="size-4" />}
          </button>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Close ATS panel"
            className="grid size-8 place-items-center rounded-md text-ink-soft hover:bg-paper hover:text-ink"
          >
            <X className="size-4" />
          </button>
        </div>
      </div>

      <div className="h-[calc(100%-3rem)] overflow-auto p-4">
        {!result ? (
          <div className="grid h-full place-items-center text-center">
            <div>
              <p className="text-sm text-ink-soft">See how your résumé scores against the job description.</p>
              <button
                type="button"
                onClick={() => runAts()}
                disabled={status === 'running'}
                className="mt-3 inline-flex items-center gap-2 rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-60"
              >
                {status === 'running' ? (
                  <>
                    <Loader2 className="size-4 animate-spin" /> Analyzing…
                  </>
                ) : (
                  'Run ATS check'
                )}
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            {result.hasJobDescription ? (
              <div className="flex flex-col items-center">
                <AtsGauge score={result.overall} />
              </div>
            ) : (
              <div className="rounded-xl border border-line bg-paper p-4">
                <p className="text-sm font-medium text-ink">Format &amp; readiness check</p>
                <p className="mt-1 text-xs leading-relaxed text-ink-soft">
                  There's no job description to match against, so this is a format &amp; readiness
                  check — not an ATS match score. Paste a job description in the AI dock, then re-run
                  for your real ATS match score.
                </p>
              </div>
            )}

            <div className="space-y-3.5">
              {result.dimensions.map((d) => (
                <div key={d.key}>
                  <div className="mb-1 flex items-center justify-between text-sm">
                    <span className="font-medium">{d.label}</span>
                    <span style={{ color: dimColor(d.score) }}>{Math.round(d.score)}</span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-line">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{ width: `${Math.max(0, Math.min(100, d.score))}%`, background: dimColor(d.score) }}
                    />
                  </div>
                  <ul className="mt-2 space-y-1.5">
                    {d.checks.map((c) => (
                      <li key={c.id} className="flex items-start gap-2 text-xs">
                        <StatusIcon status={c.status} />
                        <span>
                          <span className="font-medium text-ink">{c.label}.</span>{' '}
                          <span className="text-ink-soft">{c.detail}</span>
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>

            {result.hasJobDescription && result.missingKeywords.length > 0 && (
              <div>
                <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-ink-soft">
                  Missing keywords
                </h3>
                <div className="flex flex-wrap gap-1.5">
                  {result.missingKeywords.slice(0, 24).map((k) => (
                    <span key={k} className="rounded-full border border-line px-2 py-0.5 text-xs text-ink-soft">
                      {k}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={improveWithAi}
              disabled={improving}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-accent px-3 py-2 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-60"
            >
              {improving ? (
                <>
                  <Loader2 className="size-4 animate-spin" /> Improving…
                </>
              ) : (
                <>
                  <Sparkles className="size-4" /> Improve with AI
                </>
              )}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
