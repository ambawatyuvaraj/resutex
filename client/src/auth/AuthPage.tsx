import { useState, type FormEvent } from 'react';
import { Loader2, FileCode2, Upload, Sparkles, Gauge, Check, Moon, ArrowRight } from 'lucide-react';
import { signIn, signUp } from '../lib/api';
import { useAuthStore } from '../store/authStore';
import { useThemeStore } from '../store/themeStore';

type Mode = 'signin' | 'signup';

const HERO_POINTS = [
  'Live LaTeX → PDF preview',
  'Import any PDF or LaTeX résumé',
  'AI tailoring to any job',
  'Real-world ATS score',
];

const FEATURES = [
  {
    Icon: FileCode2,
    title: 'Live LaTeX editor',
    body: 'Type LaTeX on the left, watch the PDF compile on the right — sub-second, like Overleaf.',
  },
  {
    Icon: Upload,
    title: 'Import anything',
    body: 'Drop in a PDF or LaTeX résumé. Keep its exact design, or rebuild it in a clean, ATS-friendly template.',
  },
  {
    Icon: Sparkles,
    title: 'Tailor with AI',
    body: 'Paste a job description and get a truthful, high-impact rewrite — reviewed before it’s applied.',
  },
  {
    Icon: Gauge,
    title: 'Beat the ATS',
    body: 'Score your résumé like a real applicant-tracking system, with concrete, specific fixes.',
  },
];

function Field({
  label,
  value,
  onChange,
  type = 'text',
  autoComplete,
  autoFocus,
  hint,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  autoComplete?: string;
  autoFocus?: boolean;
  hint?: string;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-ink-soft">{label}</span>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        required
        autoComplete={autoComplete}
        autoFocus={autoFocus}
        className="w-full rounded-lg border border-line bg-paper px-3 py-2 text-sm text-ink outline-none transition-colors focus:border-accent"
      />
      {hint && <span className="mt-1 block text-[11px] text-ink-soft">{hint}</span>}
    </label>
  );
}

/** Landing page + sign in / create account gate. */
export function AuthPage() {
  const setUser = useAuthStore((s) => s.setUser);
  const startGuest = useAuthStore((s) => s.startGuest);
  const toggleTheme = useThemeStore((s) => s.toggle);
  const [mode, setMode] = useState<Mode>('signin');
  const [login, setLogin] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const switchMode = (m: Mode) => {
    setMode(m);
    setError(null);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const user =
        mode === 'signin'
          ? await signIn({ login: login.trim(), password })
          : await signUp({ username: username.trim(), email: email.trim(), password });
      setUser(user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative min-h-screen overflow-hidden bg-paper text-ink">
      {/* atmosphere: faint engineering dot-grid + a soft ink-blue glow */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage: 'radial-gradient(var(--line) 1px, transparent 1px)',
          backgroundSize: '22px 22px',
          maskImage: 'radial-gradient(120% 80% at 70% 0%, black, transparent 75%)',
          WebkitMaskImage: 'radial-gradient(120% 80% at 70% 0%, black, transparent 75%)',
          opacity: 0.5,
        }}
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -right-32 -top-40 h-[34rem] w-[34rem] rounded-full blur-3xl"
        style={{ background: 'radial-gradient(closest-side, color-mix(in oklch, var(--accent) 22%, transparent), transparent)' }}
      />

      <div className="relative mx-auto flex min-h-screen max-w-6xl flex-col px-5 sm:px-8">
        <header className="flex items-center justify-between py-5">
          <div className="flex items-center gap-2">
            <span className="text-lg text-accent" aria-hidden>
              ◆
            </span>
            <span className="font-display text-xl tracking-tight">ResuTeX</span>
          </div>
          <div className="flex items-center gap-4">
            <span className="hidden font-mono text-[11px] uppercase tracking-[0.2em] text-ink-soft sm:block">
              LaTeX · AI · ATS-ready
            </span>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="grid size-8 place-items-center rounded-md text-ink-soft transition-colors hover:bg-surface hover:text-ink"
            >
              <Moon className="size-4" />
            </button>
          </div>
        </header>

        <main className="grid flex-1 items-center gap-10 py-6 lg:grid-cols-[1.05fr_0.95fr] lg:gap-16">
          {/* Pitch */}
          <div className="animate-fade-up">
            <p className="mb-3 font-mono text-xs uppercase tracking-[0.22em] text-accent">
              Résumés, engineered
            </p>
            <h1 className="font-display text-4xl leading-[1.05] tracking-tight sm:text-5xl">
              The résumé editor that <span className="italic text-accent">thinks in LaTeX.</span>
            </h1>
            <p className="mt-5 max-w-md text-base leading-relaxed text-ink-soft">
              A focused editor with a live PDF preview. Import any résumé, tailor it to the job with
              AI, and check your real ATS score — all in clean, exportable LaTeX.
            </p>
            <ul className="mt-6 grid max-w-md gap-2.5 sm:grid-cols-2">
              {HERO_POINTS.map((p) => (
                <li key={p} className="flex items-center gap-2 text-sm text-ink">
                  <Check className="size-4 shrink-0 text-accent" /> {p}
                </li>
              ))}
            </ul>

            <div className="mt-7 flex flex-wrap items-center gap-x-4 gap-y-2">
              <button
                type="button"
                onClick={startGuest}
                className="group inline-flex items-center gap-2 rounded-lg bg-accent px-4 py-2.5 text-sm font-medium text-white transition-opacity hover:opacity-90"
              >
                Start writing — it’s free
                <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
              </button>
              <span className="text-xs text-ink-soft">No account needed · download instantly</span>
            </div>
          </div>

          {/* Auth card */}
          <div className="animate-fade-up [animation-delay:120ms]">
            <div className="mx-auto w-full max-w-sm rounded-2xl border border-line bg-surface p-6 shadow-xl">
              <h2 className="font-display text-lg tracking-tight">
                {mode === 'signin' ? 'Welcome back' : 'Create your account'}
              </h2>
              <p className="mb-4 mt-0.5 text-xs text-ink-soft">
                {mode === 'signin'
                  ? 'Sign in to your saved résumés and history.'
                  : 'Create an account to save and revisit your work.'}
              </p>

              <div className="mb-4 inline-flex w-full rounded-lg border border-line p-0.5 text-sm">
                {(['signin', 'signup'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => switchMode(m)}
                    className={`flex-1 rounded-md px-3 py-1.5 font-medium transition-colors ${
                      mode === m ? 'bg-accent text-white' : 'text-ink-soft hover:text-ink'
                    }`}
                  >
                    {m === 'signin' ? 'Sign in' : 'Create account'}
                  </button>
                ))}
              </div>

              <form onSubmit={submit} className="space-y-3">
                {mode === 'signin' ? (
                  <Field
                    label="Username or email"
                    value={login}
                    onChange={setLogin}
                    autoComplete="username"
                    autoFocus
                  />
                ) : (
                  <>
                    <Field
                      label="Username"
                      value={username}
                      onChange={setUsername}
                      autoComplete="username"
                      autoFocus
                    />
                    <Field
                      label="Email"
                      type="email"
                      value={email}
                      onChange={setEmail}
                      autoComplete="email"
                    />
                  </>
                )}
                <Field
                  label="Password"
                  type="password"
                  value={password}
                  onChange={setPassword}
                  autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                  hint={mode === 'signup' ? 'At least 8 characters.' : undefined}
                />

                {error && (
                  <p className="text-sm" style={{ color: 'var(--err)' }}>
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-accent px-3 py-2.5 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-60"
                >
                  {submitting && <Loader2 className="size-4 animate-spin" />}
                  {mode === 'signin' ? 'Sign in' : 'Create account'}
                </button>
              </form>

              <p className="mt-4 text-center text-xs text-ink-soft">
                {mode === 'signin' ? 'New here? ' : 'Already have an account? '}
                <button
                  type="button"
                  className="font-medium text-accent hover:underline"
                  onClick={() => switchMode(mode === 'signin' ? 'signup' : 'signin')}
                >
                  {mode === 'signin' ? 'Create an account' : 'Sign in'}
                </button>
              </p>
            </div>
            <p className="mx-auto mt-3 max-w-sm text-center text-[11px] leading-relaxed text-ink-soft">
              Free to use · Private to your account · Export to clean LaTeX
            </p>
          </div>
        </main>

        {/* Feature strip */}
        <section className="animate-fade-up border-t border-line py-8 [animation-delay:240ms]">
          <div className="grid gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURES.map(({ Icon, title, body }) => (
              <div key={title}>
                <div className="mb-2.5 grid size-9 place-items-center rounded-lg bg-accent-soft text-accent">
                  <Icon className="size-4" />
                </div>
                <h3 className="text-sm font-semibold text-ink">{title}</h3>
                <p className="mt-1 text-xs leading-relaxed text-ink-soft">{body}</p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
