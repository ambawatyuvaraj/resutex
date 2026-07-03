import { DEFAULT_LOCAL_BASE_URL, type AppSettings } from '@resutex/shared';

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface ChatOptions {
  messages: ChatMessage[];
  temperature?: number;
  maxTokens?: number;
  /** Image data URLs (e.g. rasterised PDF pages) to attach to the last user message. */
  images?: string[];
}

/** OpenAI multimodal content parts: plain text plus any number of images. */
type ContentPart =
  | { type: 'text'; text: string }
  | { type: 'image_url'; image_url: { url: string } };

/**
 * Fold image data URLs into the final user message as OpenAI-style multimodal
 * content. Other messages (and the case of no images) are left untouched so
 * text-only providers keep receiving plain string content.
 */
function withImages(
  messages: ChatMessage[],
  images?: string[],
): Array<ChatMessage | { role: ChatMessage['role']; content: ContentPart[] }> {
  if (!images || images.length === 0) return messages;
  const lastUser = messages.map((m) => m.role).lastIndexOf('user');
  return messages.map((m, i) => {
    if (i !== lastUser) return m;
    const parts: ContentPart[] = [{ type: 'text', text: m.content }];
    for (const url of images) parts.push({ type: 'image_url', image_url: { url } });
    return { role: m.role, content: parts };
  });
}

export interface LLMProvider {
  id: string;
  label: string;
  supportsPDF: boolean;
  chat(opts: ChatOptions): Promise<string>;
}

export interface OpenAICompatConfig {
  id: string;
  label: string;
  baseURL: string;
  model: string;
  apiKey: string;
  supportsPDF?: boolean;
  /** How many times to retry transient upstream failures (default 3). */
  maxRetries?: number;
  /** Base backoff in ms; doubles each retry (default 600). */
  retryBaseMs?: number;
  /** Injectable delay (tests pass a no-op). */
  sleep?: (ms: number) => Promise<void>;
  /** After each request, tell a local Ollama server to unload the model
   *  (keep_alive: 0) so it frees VRAM/RAM immediately. Best-effort. */
  unloadAfter?: boolean;
}

/**
 * Ask a local Ollama server to unload the model now (free VRAM/RAM) instead of
 * keeping it resident for its default ~5 min. Best-effort: derives the native
 * API from the OpenAI base URL (strip `/v1`) and POSTs keep_alive:0; any failure
 * (LM Studio, server down, non-Ollama) is swallowed so it never breaks a reply.
 */
async function unloadLocalModel(baseURL: string, model: string): Promise<void> {
  try {
    const native = baseURL.replace(/\/v1\/?$/, '');
    await fetch(`${native}/api/generate`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ model, keep_alive: 0 }),
    });
  } catch {
    /* best-effort: unloading is an optimisation, not required for correctness */
  }
}

/**
 * Strip chain-of-thought that "reasoning" models (Qwen3, DeepSeek-R1, …) emit
 * before their answer, so the structured output we feed into LaTeX/JSON stays
 * clean. Removes well-formed <think>…</think> blocks; if a stray, unclosed
 * <think> remains (truncated output), drops everything from it onward.
 */
export function stripReasoning(text: string): string {
  let out = text.replace(/<think>[\s\S]*?<\/think>/gi, '');
  const open = out.search(/<think>/i);
  if (open !== -1 && !/<\/think>/i.test(out.slice(open))) out = out.slice(0, open);
  return out.trim();
}

// Transient server-side hiccups worth retrying. NOT 429: retrying a rate limit
// just spends more of the quota — we fail fast on 429 and fall back to another
// provider instead (see createFallbackProvider). Client errors (4xx) aren't retried.
const RETRYABLE_STATUS = new Set([408, 409, 425, 500, 502, 503, 529]);
const realSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Adapter for any OpenAI-compatible chat endpoint (Groq/Gemini/OpenAI/Anthropic/DeepSeek/...). */
export function createOpenAICompatProvider(config: OpenAICompatConfig): LLMProvider {
  const maxRetries = config.maxRetries ?? 3;
  const retryBaseMs = config.retryBaseMs ?? 600;
  const sleep = config.sleep ?? realSleep;

  return {
    id: config.id,
    label: config.label,
    supportsPDF: config.supportsPDF ?? false,
    async chat({ messages, temperature = 0.2, maxTokens, images }) {
      const body = JSON.stringify({
        model: config.model,
        messages: withImages(messages, images),
        temperature,
        ...(maxTokens ? { max_tokens: maxTokens } : {}),
      });

      let lastError = '';
      for (let attempt = 0; attempt <= maxRetries; attempt++) {
        let res: Response;
        try {
          res = await fetch(`${config.baseURL}/chat/completions`, {
            method: 'POST',
            headers: { 'content-type': 'application/json', authorization: `Bearer ${config.apiKey}` },
            body,
          });
        } catch (err) {
          // Network blip — retry a few times before giving up.
          lastError = `${config.label} request failed: ${err instanceof Error ? err.message : String(err)}`;
          if (attempt < maxRetries) {
            await sleep(retryBaseMs * 2 ** attempt);
            continue;
          }
          throw new Error(lastError);
        }

        if (res.ok) {
          const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
          const content = stripReasoning(data.choices?.[0]?.message?.content ?? '');
          if (config.unloadAfter) await unloadLocalModel(config.baseURL, config.model);
          return content;
        }

        const detail = await res.text().catch(() => '');
        lastError = `${config.label} request failed: ${res.status} ${detail}`.trim();
        if (RETRYABLE_STATUS.has(res.status) && attempt < maxRetries) {
          await sleep(retryBaseMs * 2 ** attempt);
          continue;
        }
        throw new Error(lastError);
      }
      throw new Error(lastError || `${config.label} request failed`);
    },
  };
}

/**
 * Wrap several providers so a chat() that fails on the first (rate limit, outage,
 * bad key) is automatically retried on the next configured provider. This keeps
 * the app working when one key is throttled — it uses whatever key still works.
 */
export function createFallbackProvider(providers: LLMProvider[]): LLMProvider {
  const primary = providers[0];
  return {
    id: primary.id,
    label: primary.label,
    supportsPDF: primary.supportsPDF,
    async chat(opts) {
      let lastError: unknown;
      for (const p of providers) {
        // A text-only fallback can't use images — drop them for that provider.
        const callOpts = p.supportsPDF ? opts : { ...opts, images: undefined };
        try {
          return await p.chat(callOpts);
        } catch (err) {
          lastError = err;
          // A malformed request (400) fails on every provider — don't waste the rest.
          if (/\b400\b/.test(err instanceof Error ? err.message : '')) throw err;
        }
      }
      throw lastError instanceof Error ? lastError : new Error('All AI providers failed');
    },
  };
}

interface ProviderDef {
  id: string;
  label: string;
  baseURL: string;
  defaultModel: string;
  envKey: string;
  supportsPDF: boolean;
  /** Self-hosted (Ollama / LM Studio): base URL is admin-configurable, no key required. */
  local?: boolean;
}

// Every provider here speaks the OpenAI chat-completions protocol (Anthropic and
// Gemini both expose OpenAI-compatible endpoints), so one adapter serves them all.
export const PROVIDER_DEFS: ProviderDef[] = [
  { id: 'groq', label: 'Groq', baseURL: 'https://api.groq.com/openai/v1', defaultModel: 'llama-3.3-70b-versatile', envKey: 'GROQ_API_KEY', supportsPDF: false },
  { id: 'gemini', label: 'Google Gemini', baseURL: 'https://generativelanguage.googleapis.com/v1beta/openai', defaultModel: 'gemini-2.5-flash', envKey: 'GEMINI_API_KEY', supportsPDF: true },
  { id: 'openai', label: 'OpenAI (ChatGPT)', baseURL: 'https://api.openai.com/v1', defaultModel: 'gpt-4o-mini', envKey: 'OPENAI_API_KEY', supportsPDF: false },
  { id: 'anthropic', label: 'Anthropic (Claude)', baseURL: 'https://api.anthropic.com/v1', defaultModel: 'claude-sonnet-4-6', envKey: 'ANTHROPIC_API_KEY', supportsPDF: false },
  { id: 'deepseek', label: 'DeepSeek', baseURL: 'https://api.deepseek.com/v1', defaultModel: 'deepseek-chat', envKey: 'DEEPSEEK_API_KEY', supportsPDF: false },
  { id: 'mistral', label: 'Mistral', baseURL: 'https://api.mistral.ai/v1', defaultModel: 'mistral-medium-latest', envKey: 'MISTRAL_API_KEY', supportsPDF: false },
  { id: 'openrouter', label: 'OpenRouter', baseURL: 'https://openrouter.ai/api/v1', defaultModel: 'meta-llama/llama-3.3-70b-instruct:free', envKey: 'OPENROUTER_API_KEY', supportsPDF: false },
  { id: 'cerebras', label: 'Cerebras', baseURL: 'https://api.cerebras.ai/v1', defaultModel: 'llama-3.3-70b', envKey: 'CEREBRAS_API_KEY', supportsPDF: false },
  { id: 'nvidia', label: 'NVIDIA NIM', baseURL: 'https://integrate.api.nvidia.com/v1', defaultModel: 'deepseek-ai/deepseek-v4-flash', envKey: 'NVIDIA_API_KEY', supportsPDF: false },
  { id: 'local', label: 'Local model', baseURL: DEFAULT_LOCAL_BASE_URL, defaultModel: 'qwen2.5:7b', envKey: 'LOCAL_API_KEY', supportsPDF: false, local: true },
];

/**
 * The base URL for a provider. Only the `local` provider is overridable (point
 * it at Ollama / LM Studio on any host); cloud endpoints stay fixed so an admin
 * can't repoint them at an internal target (SSRF).
 */
export function baseUrlFor(def: ProviderDef, settings: AppSettings, env: Env): string {
  if (!def.local) return def.baseURL;
  return settings.baseUrls?.local?.trim() || env.LOCAL_AI_BASE_URL?.trim() || def.baseURL;
}

/**
 * Whether a provider is usable. Cloud providers need an API key; the local
 * provider just needs to be enabled (a base URL configured) — Ollama needs no key.
 */
export function isConfigured(def: ProviderDef, settings: AppSettings, env: Env): boolean {
  if (def.local) return Boolean(settings.baseUrls?.local?.trim() || env.LOCAL_AI_BASE_URL?.trim());
  return Boolean(keyFor(settings, env, def.id));
}

export type Env = Record<string, string | undefined>;

/** Resolve the API key for a provider: user-supplied (settings) wins over env. */
export function keyFor(settings: AppSettings, env: Env, providerId: string): string | undefined {
  const def = PROVIDER_DEFS.find((p) => p.id === providerId);
  if (!def) return undefined;
  // Local servers (Ollama) ignore the key; LM Studio / secured setups may set
  // one. Always hand the OpenAI client a non-empty token so it sends a header.
  if (def.local) return settings.apiKeys[providerId] || env.LOCAL_API_KEY || 'local';
  return settings.apiKeys[providerId] || env[def.envKey] || undefined;
}

function build(def: ProviderDef, settings: AppSettings, env: Env, apiKey: string): LLMProvider {
  const model = settings.models[def.id] || def.defaultModel;
  return createOpenAICompatProvider({
    id: def.id,
    label: def.label,
    baseURL: baseUrlFor(def, settings, env),
    model,
    apiKey,
    supportsPDF: def.local ? settings.localVision : def.supportsPDF,
    // A down local server shouldn't stall the app with long retry backoff.
    ...(def.local ? { maxRetries: 1, retryBaseMs: 200, unloadAfter: settings.localUnload } : {}),
  });
}

/**
 * Resolve a usable provider. Prefers the requested/active provider, then chains
 * every OTHER configured provider behind it as automatic fallbacks — so if the
 * active key is rate-limited or down, the app transparently uses another key.
 */
export function resolveProvider(
  settings: AppSettings,
  env: Env,
  providerId?: string,
): LLMProvider | null {
  // Lead with an explicit request, else the admin's configured fallback order,
  // else just the active provider. Then append every OTHER provider so a
  // configured key is never wasted — deduped, original order preserved.
  const lead = providerId
    ? [providerId]
    : settings.providerOrder?.length
      ? settings.providerOrder
      : [settings.activeProvider];
  const seen = new Set<string>();
  const ordered = [...lead, ...PROVIDER_DEFS.map((p) => p.id)].filter((id) =>
    seen.has(id) ? false : (seen.add(id), true),
  );
  const providers: LLMProvider[] = [];
  for (const id of ordered) {
    const def = PROVIDER_DEFS.find((p) => p.id === id);
    if (!def || !isConfigured(def, settings, env)) continue;
    providers.push(build(def, settings, env, keyFor(settings, env, id) ?? 'local'));
  }
  if (providers.length === 0) return null;
  return providers.length === 1 ? providers[0] : createFallbackProvider(providers);
}

/** Build a single provider by id (no fallback chain), or null if it isn't configured. */
export function buildProviderById(
  settings: AppSettings,
  env: Env,
  providerId: string,
): LLMProvider | null {
  const def = PROVIDER_DEFS.find((p) => p.id === providerId);
  if (!def || !isConfigured(def, settings, env)) return null;
  return build(def, settings, env, keyFor(settings, env, providerId) ?? 'local');
}

/** Which providers are currently usable (cloud: has a key; local: enabled). */
export function configuredProviders(settings: AppSettings, env: Env): Record<string, boolean> {
  return Object.fromEntries(PROVIDER_DEFS.map((p) => [p.id, isConfigured(p, settings, env)]));
}

/**
 * Turn a raw provider/API error into a short, actionable message for the user.
 * Free-tier models routinely hit quota/rate limits — say what to do about it.
 */
export function aiErrorMessage(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (/\b429\b|quota|rate.?limit|exceeded|resource.?exhausted/i.test(msg)) {
    return 'The AI provider is rate-limited or out of quota right now. Wait a minute and try again, or add another provider’s free API key in Settings.';
  }
  if (/\b401\b|\b403\b|invalid.?api.?key|unauthor|permission|api key not valid/i.test(msg)) {
    return 'The AI provider rejected the API key. Check or replace it in Settings.';
  }
  if (/\b5\d\d\b|unavailable|high demand|overloaded|timed? ?out/i.test(msg)) {
    return 'The AI provider is temporarily unavailable. Please try again in a moment.';
  }
  return msg;
}
