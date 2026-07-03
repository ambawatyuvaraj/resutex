import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../app';
import { createDb } from '../db/client';
import { signUp } from '../test/authHelper';

let app: FastifyInstance;
let cookie: string;

beforeAll(async () => {
  app = buildApp({ db: createDb(':memory:') });
  await app.ready();
  cookie = await signUp(app);
});

afterAll(async () => {
  await app.close();
});

const VALID = String.raw`\documentclass{article}
\begin{document}Route test.\end{document}`;
const INVALID = String.raw`\documentclass{article}
\begin{document}\nopethisisbad\end{document}`;

describe('POST /compile', () => {
  it('is usable without auth (guests can compile)', async () => {
    const res = await app.inject({ method: 'POST', url: '/compile', payload: { source: VALID } });
    expect(res.statusCode).toBe(200);
    expect(res.json().ok).toBe(true);
  }, 30000);

  it('compiles valid source and returns a base64 PDF', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/compile',
      headers: { cookie },
      payload: { source: VALID, engine: 'pdflatex' },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.ok).toBe(true);
    expect(body.errors).toEqual([]);
    expect(typeof body.pdf).toBe('string');
    // base64 of the PDF magic "%PDF-" begins "JVBERi0".
    expect(body.pdf.startsWith('JVBERi0')).toBe(true);
    expect(body.pages).toBe(1);
  }, 30000);

  it('returns ok:false with structured errors for invalid source', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/compile',
      headers: { cookie },
      payload: { source: INVALID, engine: 'pdflatex' },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.ok).toBe(false);
    expect(body.errors.length).toBeGreaterThan(0);
  }, 30000);

  it('rejects a request with no source', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/compile',
      headers: { cookie },
      payload: { engine: 'pdflatex' },
    });
    expect(res.statusCode).toBe(400);
  });
});
