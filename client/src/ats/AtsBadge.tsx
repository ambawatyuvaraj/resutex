import { useAtsStore } from '../store/atsStore';

function color(score: number | undefined): string {
  if (score == null) return 'var(--ink-soft)';
  if (score >= 80) return 'var(--ok)';
  if (score >= 60) return 'var(--warn)';
  return 'var(--err)';
}

export function AtsBadge() {
  const result = useAtsStore((s) => s.result);
  const status = useAtsStore((s) => s.status);
  const setPanelOpen = useAtsStore((s) => s.setPanelOpen);
  // A numeric score is only meaningful against a job description; otherwise show no number.
  const score = result?.hasJobDescription ? result.overall : undefined;

  return (
    <button
      type="button"
      onClick={() => setPanelOpen(true)}
      title="ATS score"
      className="rounded-full border border-line px-2.5 py-1 font-medium transition-colors hover:bg-paper"
      style={{ color: color(score) }}
    >
      ATS {status === 'running' ? '…' : score != null ? score : '—'}
    </button>
  );
}
