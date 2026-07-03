import { describe, it, expect, vi, afterEach } from 'vitest';
import { base64ToBytes, compileResume } from './api';

describe('base64ToBytes', () => {
  it('decodes base64 into the original bytes', () => {
    // "%PDF-" encodes to "JVBERi0="
    const bytes = base64ToBytes('JVBERi0=');
    expect(Array.from(bytes)).toEqual([0x25, 0x50, 0x44, 0x46, 0x2d]);
  });
});

describe('compileResume', () => {
  afterEach(() => vi.restoreAllMocks());

  it('POSTs source+engine to /api/compile and returns the parsed response', async () => {
    const json = {
      ok: true,
      errors: [],
      warnings: [],
      pages: 1,
      durationMs: 5,
      cached: false,
      pdf: 'JVBERi0=',
      log: '',
    };
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => json });
    vi.stubGlobal('fetch', fetchMock);

    const res = await compileResume('\\documentclass{article}', 'pdflatex');

    expect(fetchMock).toHaveBeenCalledWith('/api/compile', expect.objectContaining({ method: 'POST' }));
    const sentBody = JSON.parse(fetchMock.mock.calls[0][1].body as string);
    expect(sentBody).toEqual({ source: '\\documentclass{article}', engine: 'pdflatex' });
    expect(res.ok).toBe(true);
    expect(res.pdf).toBe('JVBERi0=');
  });

  it('throws when the server responds with a non-2xx status', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 500 }));
    await expect(compileResume('x', 'pdflatex')).rejects.toThrow();
  });
});
