function scoreColor(score: number): string {
  if (score >= 80) return 'var(--ok)';
  if (score >= 60) return 'var(--warn)';
  return 'var(--err)';
}

export function AtsGauge({ score }: { score: number }) {
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const pct = Math.max(0, Math.min(100, score)) / 100;
  const color = scoreColor(score);

  return (
    <svg width="140" height="140" viewBox="0 0 140 140" role="img" aria-label={`ATS score ${Math.round(score)}`}>
      <circle cx="70" cy="70" r={radius} fill="none" stroke="var(--line)" strokeWidth="10" />
      <circle
        cx="70"
        cy="70"
        r={radius}
        fill="none"
        stroke={color}
        strokeWidth="10"
        strokeLinecap="round"
        strokeDasharray={circumference}
        strokeDashoffset={circumference * (1 - pct)}
        transform="rotate(-90 70 70)"
        style={{ transition: 'stroke-dashoffset 600ms cubic-bezier(0.22,1,0.36,1)' }}
      />
      <text
        x="70"
        y="68"
        textAnchor="middle"
        dominantBaseline="central"
        className="font-display"
        style={{ fontSize: 36, fill: 'var(--ink)' }}
      >
        {Math.round(score)}
      </text>
      <text x="70" y="96" textAnchor="middle" style={{ fontSize: 11, fill: 'var(--ink-soft)' }}>
        out of 100
      </text>
    </svg>
  );
}
