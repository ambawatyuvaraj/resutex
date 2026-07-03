import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../app';
import { createDb } from '../db/client';
import { compileLatex } from '../compile/latex';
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

const BOUNDARY = '----resutexTestBoundary7MA4YWxkTrZu0gW';

/** Build a minimal multipart/form-data body with a single file field. */
function multipartFile(field: string, filename: string, contents: Buffer): Buffer {
  const head = Buffer.from(
    `--${BOUNDARY}\r\n` +
      `Content-Disposition: form-data; name="${field}"; filename="${filename}"\r\n` +
      `Content-Type: application/pdf\r\n\r\n`,
  );
  const tail = Buffer.from(`\r\n--${BOUNDARY}--\r\n`);
  return Buffer.concat([head, contents, tail]);
}

const RESUME_JSON = JSON.stringify({
  contact: { name: 'John Tester', email: 'john@test.com' },
  sections: [
    {
      title: 'Experience',
      kind: 'experience',
      entries: [
        { title: 'Engineer', organization: 'Acme', bullets: ['Built things that worked'] },
      ],
    },
  ],
});

const GOOD_LATEX =
  '\\documentclass{article}\\begin{document}John Tester, john@test.com, Engineer at Acme.\\end{document}';
const BAD_LATEX = '\\documentclass{article}\\begin{document}\\notarealcommand\\end{document}';

/**
 * Mock the provider, branching on which prompt is being answered: the reproduce
 * step (system prompt mentions "LaTeX engineer") vs the structured-extract
 * fallback (mentions "JSON"). Lets each test drive the two paths independently.
 */
function mockProvider(reproLatex: string): ReturnType<typeof vi.fn> {
  return vi.fn().mockImplementation((_url: string, init: { body: string }) => {
    const body = JSON.parse(init.body) as { messages: { role: string; content: unknown }[] };
    const sys = String(body.messages.find((m) => m.role === 'system')?.content ?? '');
    const content = sys.includes('LaTeX engineer') ? reproLatex : RESUME_JSON;
    return Promise.resolve({
      ok: true,
      json: async () => ({ choices: [{ message: { content } }] }),
    });
  });
}

describe('POST /ai/import-pdf', () => {
  it('400s when no AI provider is configured', async () => {
    const body = multipartFile('file', 'resume.pdf', Buffer.from('%PDF-1.4 dummy'));
    const res = await app.inject({
      method: 'POST',
      url: '/ai/import-pdf',
      payload: body,
      headers: { 'content-type': `multipart/form-data; boundary=${BOUNDARY}`, cookie },
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().error).toMatch(/provider/i);
  });

  async function realPdf(): Promise<Buffer> {
    const compiled = await compileLatex({
      source:
        '\\documentclass{article}\\begin{document}John Tester, john@test.com, Engineer at Acme.\\end{document}',
      engine: 'pdflatex',
    });
    expect(compiled.pdf).not.toBeNull();
    return compiled.pdf as Buffer;
  }

  async function importPdf(pdf: Buffer, mode?: string) {
    await app.inject({
      method: 'PUT',
      url: '/settings',
      headers: { cookie },
      payload: { activeProvider: 'groq', apiKeys: { groq: 'k' } },
    });
    const body = multipartFile('file', 'resume.pdf', pdf);
    return app.inject({
      method: 'POST',
      url: mode ? `/ai/import-pdf?mode=${mode}` : '/ai/import-pdf',
      payload: body,
      headers: { 'content-type': `multipart/form-data; boundary=${BOUNDARY}`, cookie },
    });
  }

  it('reproduces a PDF as faithful LaTeX (primary path)', async () => {
    const pdf = await realPdf();
    vi.stubGlobal('fetch', mockProvider(GOOD_LATEX));

    const res = await importPdf(pdf);

    expect(res.statusCode).toBe(200);
    const json = res.json();
    expect(json.ok).toBe(true);
    expect(json.source).toContain('John Tester');
    // The reproduced source is the model's LaTeX, not the house template.
    expect(json.source).not.toContain('\\section');
  }, 60000);

  it('mode=clean skips reproduction and uses the house template even if reproduction would work', async () => {
    const pdf = await realPdf();
    // Even though reproduction WOULD compile (GOOD_LATEX), clean mode must not use it.
    vi.stubGlobal('fetch', mockProvider(GOOD_LATEX));

    const res = await importPdf(pdf, 'clean');

    expect(res.statusCode).toBe(200);
    const json = res.json();
    expect(json.ok).toBe(true);
    expect(json.source).toContain('John Tester');
    expect(json.source).toContain('\\section'); // rendered via the house template
  }, 60000);

  it('falls back to the structured template when reproduction will not compile', async () => {
    const pdf = await realPdf();
    vi.stubGlobal('fetch', mockProvider(BAD_LATEX));

    const res = await importPdf(pdf);

    expect(res.statusCode).toBe(200);
    const json = res.json();
    expect(json.ok).toBe(true);
    // Fallback renders via the house template (sections), still carrying the content.
    expect(json.source).toContain('John Tester');
    expect(json.source).toContain('\\section');
  }, 60000);
});
