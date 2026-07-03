import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { DEFAULT_RESUME_TEX } from '@resutex/shared';
import { buildApp } from '../app';
import { createDb } from '../db/client';
import { signUp } from '../test/authHelper';

let app: FastifyInstance;
let cookie: string;

beforeAll(async () => {
  app = buildApp({ db: createDb(':memory:'), env: {} });
  await app.ready();
  cookie = await signUp(app);
});

afterAll(async () => {
  await app.close();
});

describe('POST /ats/analyze (integration, real pdflatex + pdftotext)', () => {
  it('analyzes a compiled résumé against a job description', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/ats/analyze',
      headers: { cookie },
      payload: {
        source: DEFAULT_RESUME_TEX,
        jobDescription: 'Backend engineer with Go, Kubernetes, PostgreSQL, gRPC and AWS.',
      },
    });

    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.overall).toBeGreaterThan(0);
    expect(body.hasJobDescription).toBe(true);
    expect(body.matchedKeywords.length).toBeGreaterThan(0);
    expect(body.dimensions).toHaveLength(3);
  }, 45000);

  it('rejects an empty source with 400', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/ats/analyze',
      headers: { cookie },
      payload: { source: '' },
    });
    expect(res.statusCode).toBe(400);
  });
});
