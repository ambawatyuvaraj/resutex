export interface AppPreferences {
  applyMode: 'review' | 'auto';
  atsAutoRun: boolean;
  theme: 'light' | 'dark' | 'system';
}

export interface AppSettings {
  activeProvider: string;
  /** Ordered fallback chain: try these provider ids in order, then any other
   *  configured provider. Empty → just `activeProvider` then the rest. */
  providerOrder: string[];
  /** Per-provider model override (providerId → model id). */
  models: Record<string, string>;
  /** Per-provider user-supplied API key (providerId → key). Server-side only. */
  apiKeys: Record<string, string>;
  /** Per-provider base-URL override. Only honoured for the `local` provider
   *  (point it at Ollama / LM Studio); cloud endpoints stay fixed. */
  baseUrls: Record<string, string>;
  /** The local model is multimodal (can read rasterised PDF pages) — enables
   *  Faithful import to run on the local model too. */
  localVision: boolean;
  /** Unload the local model after each request (Ollama keep_alive: 0) so it
   *  frees VRAM/RAM immediately instead of lingering ~5 minutes. */
  localUnload: boolean;
  preferences: AppPreferences;
}

export const DEFAULT_SETTINGS: AppSettings = {
  activeProvider: 'groq',
  providerOrder: [],
  models: {},
  apiKeys: {},
  baseUrls: {},
  localVision: false,
  localUnload: false,
  preferences: { applyMode: 'review', atsAutoRun: false, theme: 'system' },
};

export interface ProviderInfo {
  id: string;
  label: string;
  defaultModel: string;
  supportsPDF: boolean;
  note?: string;
  /** Self-hosted: the user configures its server URL + model (no rate limits). */
  local?: boolean;
}

/** Client-safe provider metadata (no endpoints or keys). */
export const AI_PROVIDERS: ProviderInfo[] = [
  { id: 'groq', label: 'Groq', defaultModel: 'llama-3.3-70b-versatile', supportsPDF: false, note: 'Fast and free — great for tailoring.' },
  { id: 'gemini', label: 'Google Gemini', defaultModel: 'gemini-2.5-flash', supportsPDF: true, note: 'Free tier reads PDFs natively. Note: free tier may train on submitted data.' },
  { id: 'openai', label: 'OpenAI (ChatGPT)', defaultModel: 'gpt-4o-mini', supportsPDF: false, note: 'Paid; strong all-round quality.' },
  { id: 'anthropic', label: 'Anthropic (Claude)', defaultModel: 'claude-sonnet-4-6', supportsPDF: false, note: 'Paid; excellent writing and instruction-following.' },
  { id: 'deepseek', label: 'DeepSeek', defaultModel: 'deepseek-chat', supportsPDF: false, note: 'Low-cost; strong reasoning and coding.' },
  { id: 'mistral', label: 'Mistral', defaultModel: 'mistral-medium-latest', supportsPDF: false, note: 'Free tier; strong instruction-following.' },
  { id: 'openrouter', label: 'OpenRouter', defaultModel: 'meta-llama/llama-3.3-70b-instruct:free', supportsPDF: false, note: 'One key fronts many models.' },
  { id: 'cerebras', label: 'Cerebras', defaultModel: 'llama-3.3-70b', supportsPDF: false, note: 'Very fast; text only.' },
  { id: 'nvidia', label: 'NVIDIA NIM', defaultModel: 'deepseek-ai/deepseek-v4-flash', supportsPDF: false, note: 'Free developer tier; many models — paste any nvapi- key and set the model id.' },
  { id: 'local', label: 'Local model (Ollama / LM Studio)', defaultModel: 'qwen2.5:7b', supportsPDF: false, local: true, note: 'Runs on your own machine — no rate limits, fully private. Set the server URL + model name below; the API key is optional.' },
];

/** Default base URL for a local OpenAI-compatible server (Ollama). */
export const DEFAULT_LOCAL_BASE_URL = 'http://localhost:11434/v1';

/** Settings as exposed to the client — API keys replaced by a "configured" flag map. */
export interface PublicSettings {
  activeProvider: string;
  providerOrder: string[];
  models: Record<string, string>;
  /** Base-URL overrides (not secret) — the client shows the local server URL. */
  baseUrls: Record<string, string>;
  localVision: boolean;
  localUnload: boolean;
  preferences: AppPreferences;
  configuredProviders: Record<string, boolean>;
}
