import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../app';
import { createDb } from '../db/client';
import { signUp } from '../test/authHelper';

let app: FastifyInstance;
let cookie: string;

beforeEach(async () => {
  app = buildApp({ db: createDb(':memory:'), env: {} });
  await app.ready();
  cookie = await signUp(app); // first user → admin (can set keys)
});

afterEach(async () => {
  await app.close();
  vi.restoreAllMocks();
});

const DOC = '\\documentclass{article}\\begin{document}old\\end{document}';

describe('POST /ai/tailor', () => {
  it('400s when no AI provider is configured (guest, no auth)', async () => {
    const res = await app.inject({ method: 'POST', url: '/ai/tailor', payload: { source: DOC } });
    expect(res.statusCode).toBe(400);
    expect(res.json().error).toMatch(/provider/i);
  });

  it('tailors and returns compilable source when a key is configured', async () => {
    await app.inject({
      method: 'PUT',
      url: '/settings',
      headers: { cookie },
      payload: { activeProvider: 'groq', apiKeys: { groq: 'k' } },
    });

    const latex = '\\documentclass{article}\\begin{document}Tailored content.\\end{document}';
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ choices: [{ message: { content: `SUMMARY: did it\n${latex}` } }] }),
      }),
    );

    const res = await app.inject({
      method: 'POST',
      url: '/ai/tailor',
      headers: { cookie },
      payload: { source: DOC, jobDescription: 'Backend engineer role' },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.ok).toBe(true);
    expect(body.source).toContain('Tailored content');
    expect(body.summary).toContain('did it');
  }, 30000);
});
