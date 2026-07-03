import { useEffect, useState, type ReactNode } from 'react';
import { X, Check, Loader2, ChevronUp, ChevronDown, Plug } from 'lucide-react';
import {
  AI_PROVIDERS,
  DEFAULT_LOCAL_BASE_URL,
  type AppPreferences,
  type AppSettings,
} from '@resutex/shared';
import { testProvider } from '../lib/api';
import { useSettings, useUpdateSettings } from '../hooks/useSettings';
import { useUiStore } from '../store/uiStore';
import { useThemeStore, type Theme } from '../store/themeStore';
import { useAuthStore } from '../store/authStore';

function Segmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="inline-flex rounded-lg border border-line p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={`rounded-md px-3 py-1 text-sm transition-colors ${
            value === o.value ? 'bg-accent text-white' : 'text-ink-soft hover:text-ink'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <label className="block text-sm font-medium text-ink">{label}</label>
      {children}
    </div>
  );
}

export function SettingsDialog() {
  const open = useUiStore((s) => s.settingsOpen);
  const close = useUiStore((s) => s.closeSettings);
  const { data: settings } = useSettings();
  const update = useUpdateSettings();
  const theme = useThemeStore((s) => s.theme);
  const setTheme = useThemeStore((s) => s.setTheme);
  const isAdmin = useAuthStore((s) => s.isAdmin());

  const [provider, setProvider] = useState('groq');
  const [model, setModel] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [localUrl, setLocalUrl] = useState('');
  const [localVision, setLocalVision] = useState(false);
  const [localUnload, setLocalUnload] = useState(false);
  const [order, setOrder] = useState<string[]>([]);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; msg: string } | null>(null);
  const [prefs, setPrefs] = useState<AppPreferences>({
    applyMode: 'review',
    atsAutoRun: false,
    theme: 'system',
  });

  useEffect(() => {
    if (settings && open) {
      setProvider(settings.activeProvider);
      setModel(settings.models[settings.activeProvider] ?? '');
      setApiKey('');
      setLocalUrl(settings.baseUrls?.local ?? '');
      setLocalVision(settings.localVision ?? false);
      setLocalUnload(settings.localUnload ?? false);
      // Fallback order: saved order, else lead with the active provider.
      setOrder(
        settings.providerOrder?.length
          ? settings.providerOrder
          : [settings.activeProvider, ...AI_PROVIDERS.map((p) => p.id).filter((id) => id !== settings.activeProvider)],
      );
      setTestResult(null);
      setPrefs(settings.preferences);
    }
  }, [settings, open]);

  if (!open) return null;

  const info = AI_PROVIDERS.find((p) => p.id === provider);
  const configured = settings?.configuredProviders[provider] ?? false;

  const onProviderChange = (id: string) => {
    setProvider(id);
    setModel(settings?.models[id] ?? '');
    setApiKey('');
    setTestResult(null);
    // Pre-fill the default Ollama URL the first time Local is picked.
    if (id === 'local' && !(settings?.baseUrls?.local ?? '').trim()) {
      setLocalUrl(DEFAULT_LOCAL_BASE_URL);
    }
  };

  const onTest = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const r = await testProvider({
        provider,
        model: model.trim() || undefined,
        apiKey: apiKey.trim() || undefined,
        baseUrl: provider === 'local' ? localUrl.trim() : undefined,
      });
      setTestResult(
        r.ok
          ? { ok: true, msg: `Connected to ${r.label ?? provider}. Model replied.` }
          : { ok: false, msg: r.error ?? 'Connection failed.' },
      );
    } catch {
      setTestResult({ ok: false, msg: 'Could not reach the server.' });
    } finally {
      setTesting(false);
    }
  };

  const moveProvider = (id: string, dir: -1 | 1) => {
    setOrder((cur) => {
      const i = cur.indexOf(id);
      const j = i + dir;
      if (i === -1 || j < 0 || j >= cur.length) return cur;
      const next = [...cur];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });
  };

  const onSave = async () => {
    // Only admins manage the shared AI provider / keys / preferences. For
    // everyone else the only setting is the (client-side) theme, so just close.
    if (isAdmin) {
      const patch: Partial<AppSettings> = {
        activeProvider: provider,
        providerOrder: order,
        preferences: prefs,
      };
      if (model.trim()) patch.models = { [provider]: model.trim() };
      if (apiKey.trim()) patch.apiKeys = { [provider]: apiKey.trim() };
      if (provider === 'local') {
        patch.baseUrls = { local: localUrl.trim() };
        patch.localVision = localVision;
        patch.localUnload = localUnload;
      }
      await update.mutateAsync(patch);
    }
    close();
  };

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4 backdrop-blur-sm"
      onClick={close}
    >
      <div
        className="max-h-[90vh] w-full max-w-lg overflow-auto rounded-2xl border border-line bg-surface shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-line px-6 py-4">
          <h2 className="font-display text-xl tracking-tight">Settings</h2>
          <button
            type="button"
            onClick={close}
            aria-label="Close settings"
            className="grid size-8 place-items-center rounded-md text-ink-soft hover:bg-paper hover:text-ink"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="space-y-6 px-6 py-5">
          {isAdmin && (
          <section className="space-y-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-soft">AI provider</h3>

            <Field label="Provider">
              <select
                value={provider}
                onChange={(e) => onProviderChange(e.target.value)}
                className="w-full rounded-lg border border-line bg-paper px-3 py-2 text-sm outline-none focus:border-accent"
              >
                {AI_PROVIDERS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                    {p.supportsPDF ? '  · reads PDFs' : ''}
                  </option>
                ))}
              </select>
              {info?.note && <p className="text-xs text-ink-soft">{info.note}</p>}
            </Field>

            {info?.local && (
              <Field label="Server URL">
                <input
                  value={localUrl}
                  onChange={(e) => setLocalUrl(e.target.value)}
                  placeholder={DEFAULT_LOCAL_BASE_URL}
                  spellCheck={false}
                  className="w-full rounded-lg border border-line bg-paper px-3 py-2 font-mono text-sm outline-none focus:border-accent"
                />
                <p className="text-xs text-ink-soft">
                  Ollama: {DEFAULT_LOCAL_BASE_URL} · LM Studio: http://localhost:1234/v1
                </p>
              </Field>
            )}

            <Field label="Model">
              <input
                value={model}
                onChange={(e) => setModel(e.target.value)}
                placeholder={info?.defaultModel}
                spellCheck={false}
                className="w-full rounded-lg border border-line bg-paper px-3 py-2 font-mono text-sm outline-none focus:border-accent"
              />
            </Field>

            <Field label={info?.local ? 'API key (optional)' : 'API key'}>
              <input
                type="password"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder={
                  info?.local
                    ? 'Usually blank for Ollama'
                    : configured
                      ? '•••••••••• (saved — type to replace)'
                      : 'Paste your free API key'
                }
                autoComplete="off"
                className="w-full rounded-lg border border-line bg-paper px-3 py-2 font-mono text-sm outline-none focus:border-accent"
              />
              {!info?.local && configured && (
                <p className="flex items-center gap-1 text-xs" style={{ color: 'var(--ok)' }}>
                  <Check className="size-3" /> Key configured
                </p>
              )}
            </Field>

            {info?.local && (
              <div className="flex items-start justify-between gap-3">
                <span className="text-sm text-ink">
                  Local model reads images (vision)
                  <span className="mt-0.5 block text-xs text-ink-soft">
                    Turn on only if your model is multimodal (e.g. a “-vl” model) — lets Faithful
                    import use it.
                  </span>
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={localVision}
                  onClick={() => setLocalVision((v) => !v)}
                  className={`relative mt-0.5 h-6 w-10 shrink-0 rounded-full transition-colors ${
                    localVision ? 'bg-accent' : 'bg-line'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 size-5 rounded-full bg-white transition-all ${
                      localVision ? 'left-[18px]' : 'left-0.5'
                    }`}
                  />
                </button>
              </div>
            )}

            {info?.local && (
              <div className="flex items-start justify-between gap-3">
                <span className="text-sm text-ink">
                  Unload model after each request
                  <span className="mt-0.5 block text-xs text-ink-soft">
                    Frees VRAM/RAM immediately (keep_alive: 0) instead of keeping the model loaded
                    ~5 min. Saves memory; adds a brief reload on the next request.
                  </span>
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={localUnload}
                  onClick={() => setLocalUnload((v) => !v)}
                  className={`relative mt-0.5 h-6 w-10 shrink-0 rounded-full transition-colors ${
                    localUnload ? 'bg-accent' : 'bg-line'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 size-5 rounded-full bg-white transition-all ${
                      localUnload ? 'left-[18px]' : 'left-0.5'
                    }`}
                  />
                </button>
              </div>
            )}

            <div className="space-y-2">
              <button
                type="button"
                onClick={onTest}
                disabled={testing}
                className="inline-flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm font-medium text-ink transition-colors hover:bg-paper disabled:opacity-60"
              >
                {testing ? <Loader2 className="size-4 animate-spin" /> : <Plug className="size-4" />}
                {testing ? 'Testing…' : 'Test connection'}
              </button>
              {testResult && (
                <p
                  className="flex items-start gap-1.5 text-xs"
                  style={{ color: testResult.ok ? 'var(--ok)' : 'var(--err)' }}
                >
                  {testResult.ok ? (
                    <Check className="mt-0.5 size-3.5 shrink-0" />
                  ) : (
                    <X className="mt-0.5 size-3.5 shrink-0" />
                  )}
                  {testResult.msg}
                </p>
              )}
            </div>
          </section>
          )}

          {isAdmin && (
            <section className="space-y-3 border-t border-line pt-5">
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-soft">
                  Fallback order
                </h3>
                <p className="mt-1 text-xs text-ink-soft">
                  Tried top-to-bottom — if one is rate-limited or down, the next configured one is
                  used. Only configured providers are tried.
                </p>
              </div>
              <ul className="space-y-1.5">
                {order.map((id, i) => {
                  const meta = AI_PROVIDERS.find((p) => p.id === id);
                  if (!meta) return null;
                  const ready = settings?.configuredProviders[id] ?? false;
                  return (
                    <li
                      key={id}
                      className="flex items-center justify-between rounded-lg border border-line bg-paper px-3 py-2"
                    >
                      <span className="flex items-center gap-2 text-sm">
                        <span className="font-mono text-xs text-ink-soft">{i + 1}.</span>
                        <span className="text-ink">{meta.label}</span>
                        <span
                          className="text-[11px]"
                          style={{ color: ready ? 'var(--ok)' : 'var(--ink-soft)' }}
                          title={ready ? 'Configured' : 'Not configured — will be skipped'}
                        >
                          {ready ? '● ready' : '○ not set'}
                        </span>
                      </span>
                      <span className="flex items-center gap-0.5">
                        <button
                          type="button"
                          aria-label={`Move ${meta.label} up`}
                          disabled={i === 0}
                          onClick={() => moveProvider(id, -1)}
                          className="grid size-7 place-items-center rounded-md text-ink-soft transition-colors hover:bg-surface hover:text-ink disabled:opacity-30"
                        >
                          <ChevronUp className="size-4" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Move ${meta.label} down`}
                          disabled={i === order.length - 1}
                          onClick={() => moveProvider(id, 1)}
                          className="grid size-7 place-items-center rounded-md text-ink-soft transition-colors hover:bg-surface hover:text-ink disabled:opacity-30"
                        >
                          <ChevronDown className="size-4" />
                        </button>
                      </span>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          <section className="space-y-4 border-t border-line pt-5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-soft">Preferences</h3>

            {isAdmin && (
              <div className="flex items-center justify-between">
                <span className="text-sm text-ink">AI edits</span>
                <Segmented
                  value={prefs.applyMode}
                  onChange={(applyMode) => setPrefs((p) => ({ ...p, applyMode }))}
                  options={[
                    { value: 'review', label: 'Review' },
                    { value: 'auto', label: 'Auto-apply' },
                  ]}
                />
              </div>
            )}

            {isAdmin && (
              <div className="flex items-center justify-between">
                <span className="text-sm text-ink">Auto-run ATS after compile</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={prefs.atsAutoRun}
                  onClick={() => setPrefs((p) => ({ ...p, atsAutoRun: !p.atsAutoRun }))}
                  className={`relative h-6 w-10 rounded-full transition-colors ${
                    prefs.atsAutoRun ? 'bg-accent' : 'bg-line'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 size-5 rounded-full bg-white transition-all ${
                      prefs.atsAutoRun ? 'left-[18px]' : 'left-0.5'
                    }`}
                  />
                </button>
              </div>
            )}

            <div className="flex items-center justify-between">
              <span className="text-sm text-ink">Theme</span>
              <Segmented<Theme>
                value={theme}
                onChange={setTheme}
                options={[
                  { value: 'light', label: 'Light' },
                  { value: 'dark', label: 'Dark' },
                  { value: 'system', label: 'System' },
                ]}
              />
            </div>
          </section>
        </div>

        <div className="flex justify-end gap-2 border-t border-line px-6 py-4">
          <button
            type="button"
            onClick={close}
            className="rounded-lg px-4 py-2 text-sm text-ink-soft hover:text-ink"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onSave}
            disabled={update.isPending}
            className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-60"
          >
            {update.isPending ? 'Saving…' : 'Save'}
          </button>
        </div>
      </div>
    </div>
  );
}
