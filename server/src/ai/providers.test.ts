import { describe, it, expect, vi, afterEach } from 'vitest';
import { DEFAULT_SETTINGS } from '@resutex/shared';
import {
  createOpenAICompatProvider,
  createFallbackProvider,
  resolveProvider,
  buildProviderById,
  stripReasoning,
} from './providers';
import type { LLMProvider } from './providers';

const prefs = DEFAULT_SETTINGS.preferences;

describe('createOpenAICompatProvider', () => {
  afterEach(() => vi.restoreAllMocks());

  it('POSTs chat completions and returns the assistant text', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ choices: [{ message: { content: 'hi there' } }] }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const provider = createOpenAICompatProvider({
      id: 'x',
      label: 'X',
      baseURL: 'https://api.test/v1',
      model: 'm',
      apiKey: 'sk-1',
    });
    const out = await provider.chat({ messages: [{ role: 'user', content: 'hi' }] });

    expect(out).toBe('hi there');
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://api.test/v1/chat/completions');
    expect((init.headers as Record<string, string>).authorization).toBe('Bearer sk-1');
    const body = JSON.parse(init.body as string);
    expect(body.model).toBe('m');
    expect(body.messages[0]).toEqual({ role: 'user', content: 'hi' });
  });

  it('attaches images to the last user message as OpenAI multimodal content', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ choices: [{ message: { content: 'ok' } }] }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const provider = createOpenAICompatProvider({
      id: 'x',
      label: 'X',
      baseURL: 'https://api.test/v1',
      model: 'm',
      apiKey: 'sk-1',
    });
    await provider.chat({
      messages: [
        { role: 'system', content: 'sys' },
        { role: 'user', content: 'describe this' },
      ],
      images: ['data:image/png;base64,AAAA', 'data:image/png;base64,BBBB'],
    });

    const body = JSON.parse((fetchMock.mock.calls[0][1] as RequestInit).body as string);
    // System message stays a plain string; the last user message becomes a parts array.
    expect(body.messages[0]).toEqual({ role: 'system', content: 'sys' });
    const last = body.messages[1];
    expect(last.role).toBe('user');
    expect(Array.isArray(last.content)).toBe(true);
    expect(last.content[0]).toEqual({ type: 'text', text: 'describe this' });
    expect(last.content[1]).toEqual({
      type: 'image_url',
      image_url: { url: 'data:image/png;base64,AAAA' },
    });
    expect(last.content[2].image_url.url).toBe('data:image/png;base64,BBBB');
  });

  it('retries transient server errors (503/502) then succeeds', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 503, text: async () => 'high demand' })
      .mockResolvedValueOnce({ ok: false, status: 502, text: async () => 'bad gateway' })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ choices: [{ message: { content: 'recovered' } }] }),
      });
    vi.stubGlobal('fetch', fetchMock);

    const provider = createOpenAICompatProvider({
      id: 'x',
      label: 'X',
      baseURL: 'https://api.test/v1',
      model: 'm',
      apiKey: 'sk-1',
      sleep: async () => {}, // no real delay in tests
    });
    const out = await provider.chat({ messages: [] });

    expect(out).toBe('recovered');
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('does NOT retry 429 rate limits — fails fast so the app can fall back', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue({ ok: false, status: 429, text: async () => 'Too Many Requests' });
    vi.stubGlobal('fetch', fetchMock);
    const provider = createOpenAICompatProvider({
      id: 'x',
      label: 'X',
      baseURL: 'https://api.test/v1',
      model: 'm',
      apiKey: 'sk-1',
      sleep: async () => {},
    });
    await expect(provider.chat({ messages: [] })).rejects.toThrow(/429/);
    expect(fetchMock).toHaveBeenCalledTimes(1); // no amplification
  });

  it('does not retry client errors (400) and throws immediately', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue({ ok: false, status: 400, text: async () => 'bad request' });
    vi.stubGlobal('fetch', fetchMock);
    const provider = createOpenAICompatProvider({
      id: 'x',
      label: 'X',
      baseURL: 'https://api.test/v1',
      model: 'm',
      apiKey: 'sk-1',
      sleep: async () => {},
    });
    await expect(provider.chat({ messages: [] })).rejects.toThrow(/400/);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('throws with the status after exhausting retries on a persistent transient error', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue({ ok: false, status: 503, text: async () => 'high demand' });
    vi.stubGlobal('fetch', fetchMock);
    const provider = createOpenAICompatProvider({
      id: 'x',
      label: 'X',
      baseURL: 'https://api.test/v1',
      model: 'm',
      apiKey: 'sk-1',
      maxRetries: 2,
      sleep: async () => {},
    });
    await expect(provider.chat({ messages: [] })).rejects.toThrow(/503/);
    // 1 initial + 2 retries
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('unloads the local model (keep_alive: 0) after a request when unloadAfter is set', async () => {
    const fetchMock = vi.fn(async (url: string, _init?: RequestInit) => {
      if (String(url).includes('/api/generate')) return { ok: true, json: async () => ({}) };
      return { ok: true, json: async () => ({ choices: [{ message: { content: 'hi' } }] }) };
    });
    vi.stubGlobal('fetch', fetchMock as unknown as typeof fetch);
    const provider = createOpenAICompatProvider({
      id: 'local',
      label: 'Local',
      baseURL: 'http://localhost:11434/v1',
      model: 'qwen3:8b',
      apiKey: 'local',
      unloadAfter: true,
    });
    const reply = await provider.chat({ messages: [{ role: 'user', content: 'x' }] });
    expect(reply).toBe('hi');
    // Second call is the native unload, derived from the OpenAI base URL.
    const unload = fetchMock.mock.calls.find((c) => String(c[0]).includes('/api/generate'));
    expect(unload?.[0]).toBe('http://localhost:11434/api/generate');
    expect(JSON.parse((unload?.[1]?.body as string) ?? '{}')).toMatchObject({
      model: 'qwen3:8b',
      keep_alive: 0,
    });
  });

  it('does NOT unload when unloadAfter is off', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue({ ok: true, json: async () => ({ choices: [{ message: { content: 'hi' } }] }) });
    vi.stubGlobal('fetch', fetchMock);
    const provider = createOpenAICompatProvider({
      id: 'local',
      label: 'Local',
      baseURL: 'http://localhost:11434/v1',
      model: 'qwen3:8b',
      apiKey: 'local',
    });
    await provider.chat({ messages: [] });
    expect(fetchMock).toHaveBeenCalledTimes(1); // chat only, no unload
  });

  it('a failed unload never breaks the reply (best-effort)', async () => {
    const fetchMock = vi.fn(async (url: string, _init?: RequestInit) => {
      if (String(url).includes('/api/generate')) throw new Error('connection refused');
      return { ok: true, json: async () => ({ choices: [{ message: { content: 'ok' } }] }) };
    });
    vi.stubGlobal('fetch', fetchMock as unknown as typeof fetch);
    const provider = createOpenAICompatProvider({
      id: 'local',
      label: 'Local',
      baseURL: 'http://localhost:11434/v1',
      model: 'm',
      apiKey: 'local',
      unloadAfter: true,
    });
    await expect(provider.chat({ messages: [] })).resolves.toBe('ok');
  });
});

describe('createFallbackProvider', () => {
  const stub = (id: string, chat: LLMProvider['chat'], supportsPDF = false): LLMProvider => ({
    id,
    label: id,
    supportsPDF,
    chat,
  });

  it('falls back to the next provider when the first is rate-limited', async () => {
    const limited = stub('a', async () => {
      throw new Error('A request failed: 429 Too Many Requests');
    });
    const working = vi.fn(async () => 'from B');
    const provider = createFallbackProvider([limited, stub('b', working)]);

    expect(await provider.chat({ messages: [] })).toBe('from B');
    expect(working).toHaveBeenCalledOnce();
  });

  it('drops images when falling back to a text-only provider', async () => {
    const visionDown = stub(
      'vision',
      async () => {
        throw new Error('vision request failed: 503');
      },
      true,
    );
    const textChat = vi.fn(async (_opts: Parameters<LLMProvider['chat']>[0]) => 'text-only');
    const provider = createFallbackProvider([visionDown, stub('text', textChat, false)]);

    await provider.chat({ messages: [{ role: 'user', content: 'hi' }], images: ['data:...'] });
    expect(textChat.mock.calls[0]?.[0]?.images).toBeUndefined();
  });

  it('does not waste fallbacks on a 400 (bad request fails everywhere)', async () => {
    const bad = stub('a', async () => {
      throw new Error('A request failed: 400 bad request');
    });
    const second = vi.fn(async () => 'never');
    const provider = createFallbackProvider([bad, stub('b', second)]);

    await expect(provider.chat({ messages: [] })).rejects.toThrow(/400/);
    expect(second).not.toHaveBeenCalled();
  });
});

describe('stripReasoning', () => {
  it('removes a <think>…</think> block before the answer', () => {
    expect(stripReasoning('<think>let me plan</think>\n\\documentclass{article}')).toBe(
      '\\documentclass{article}',
    );
  });
  it('keeps a reasoning-free response untouched', () => {
    expect(stripReasoning('just the answer')).toBe('just the answer');
  });
  it('cleans a reasoning block that precedes JSON', () => {
    expect(stripReasoning('<think>plan</think>{"a":1}')).toBe('{"a":1}');
  });
  it('drops a truncated, unclosed <think> tail', () => {
    expect(stripReasoning('answer first <think>oops truncated')).toBe('answer first');
  });
});

describe('resolveProvider', () => {
  it('prefers a settings api key over the env key', () => {
    const provider = resolveProvider(
      { activeProvider: 'groq', providerOrder: [], models: {}, baseUrls: {}, localVision: false, localUnload: false, apiKeys: { groq: 'sk-user' }, preferences: prefs },
      {},
    );
    expect(provider?.id).toBe('groq');
  });

  it('falls back to the env key when no settings key is present', () => {
    const provider = resolveProvider(
      { activeProvider: 'groq', providerOrder: [], models: {}, baseUrls: {}, localVision: false, localUnload: false, apiKeys: {}, preferences: prefs },
      { GROQ_API_KEY: 'sk-env' },
    );
    expect(provider?.id).toBe('groq');
  });

  it('returns null when no key is available for the active provider', () => {
    const provider = resolveProvider(
      { activeProvider: 'groq', providerOrder: [], models: {}, baseUrls: {}, localVision: false, localUnload: false, apiKeys: {}, preferences: prefs },
      {},
    );
    expect(provider).toBeNull();
  });

  it('resolves NVIDIA NIM from its key (OpenAI-compatible)', () => {
    const provider = resolveProvider(
      { activeProvider: 'nvidia', providerOrder: [], models: {}, baseUrls: {}, localVision: false, localUnload: false, apiKeys: { nvidia: 'nvapi-x' }, preferences: prefs },
      {},
    );
    expect(provider?.id).toBe('nvidia');
  });

  it('falls back to any provider with a key when the active one has none', () => {
    const provider = resolveProvider(
      { activeProvider: 'groq', providerOrder: [], models: {}, baseUrls: {}, localVision: false, localUnload: false, apiKeys: {}, preferences: prefs },
      { GEMINI_API_KEY: 'sk-gem' },
    );
    expect(provider?.id).toBe('gemini');
  });

  it('enables the local provider from a base URL, with no API key', () => {
    const provider = resolveProvider(
      { ...DEFAULT_SETTINGS, activeProvider: 'local', baseUrls: { local: 'http://localhost:11434/v1' } },
      {},
    );
    expect(provider?.id).toBe('local');
  });

  it('treats the local provider as unconfigured without a base URL', () => {
    const provider = resolveProvider({ ...DEFAULT_SETTINGS, activeProvider: 'local' }, {});
    expect(provider).toBeNull();
  });

  it('enables the local provider from the LOCAL_AI_BASE_URL env', () => {
    const provider = resolveProvider(
      { ...DEFAULT_SETTINGS, activeProvider: 'local' },
      { LOCAL_AI_BASE_URL: 'http://localhost:11434/v1' },
    );
    expect(provider?.id).toBe('local');
  });

  it('honors providerOrder as the fallback chain head', () => {
    // local is listed first in the order and is configured → it must lead.
    const provider = resolveProvider(
      {
        ...DEFAULT_SETTINGS,
        activeProvider: 'gemini',
        providerOrder: ['local', 'gemini'],
        baseUrls: { local: 'http://localhost:11434/v1' },
      },
      { GEMINI_API_KEY: 'sk-gem' },
    );
    expect(provider?.id).toBe('local');
  });

  it('skips unconfigured providers in the order and uses the next configured one', () => {
    const provider = resolveProvider(
      { ...DEFAULT_SETTINGS, activeProvider: 'groq', providerOrder: ['groq', 'gemini'] },
      { GEMINI_API_KEY: 'sk-gem' }, // groq has no key → skipped
    );
    expect(provider?.id).toBe('gemini');
  });
});

describe('buildProviderById', () => {
  it('builds a single configured provider with no fallback chain', () => {
    const p = buildProviderById(
      { ...DEFAULT_SETTINGS, apiKeys: { groq: 'sk' } },
      {},
      'groq',
    );
    expect(p?.id).toBe('groq');
  });

  it('returns null for an unconfigured provider', () => {
    expect(buildProviderById({ ...DEFAULT_SETTINGS }, {}, 'groq')).toBeNull();
  });
});
