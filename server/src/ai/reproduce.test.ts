import { describe, it, expect, vi } from 'vitest';
import type { CompileOutput } from '../compile/latex';
import type { LLMProvider } from './providers';
import { reproduceResumeLatex } from './reproduce';

function okCompile(pages = 1): CompileOutput {
  return { ok: true, errors: [], warnings: [], pages, durationMs: 1, pdf: Buffer.from('%PDF'), log: '' };
}
function failCompile(): CompileOutput {
  return {
    ok: false,
    errors: [{ level: 'error', message: 'Undefined control sequence', file: null, line: 2 }],
    warnings: [],
    pages: null,
    durationMs: 1,
    pdf: null,
    log: '',
  };
}
function fakeProvider(chat: LLMProvider['chat'], supportsPDF = true): LLMProvider {
  return { id: 'x', label: 'X', supportsPDF, chat };
}
const DOC = '\\documentclass{article}\\begin{document}Jane\\end{document}';

describe('reproduceResumeLatex', () => {
  it('returns compilable LaTeX on the first try and forwards images to the model', async () => {
    const chat = vi.fn().mockResolvedValue(DOC);
    const compile = vi.fn().mockResolvedValue(okCompile());

    const res = await reproduceResumeLatex(
      { images: ['data:image/png;base64,AAAA'], originalPages: 1 },
      fakeProvider(chat),
      compile,
    );

    expect(res.ok).toBe(true);
    expect(res.source).toContain('\\documentclass');
    // images were passed through to the provider
    expect(chat.mock.calls[0][0].images).toEqual(['data:image/png;base64,AAAA']);
  });

  it('feeds compile errors back and repairs', async () => {
    const chat = vi
      .fn()
      .mockResolvedValueOnce('\\documentclass{article}\\broken')
      .mockResolvedValueOnce(DOC);
    const compile = vi.fn().mockResolvedValueOnce(failCompile()).mockResolvedValueOnce(okCompile());

    const res = await reproduceResumeLatex({ text: 'Jane Doe résumé' }, fakeProvider(chat, false), compile);

    expect(res.ok).toBe(true);
    expect(res.source).toContain('Jane');
    expect(chat).toHaveBeenCalledTimes(2);
  });

  it('re-tightens when the reproduction overflows the original page count', async () => {
    const chat = vi.fn().mockResolvedValueOnce(DOC).mockResolvedValueOnce(DOC);
    const compile = vi
      .fn()
      .mockResolvedValueOnce(okCompile(3)) // came out 3 pages
      .mockResolvedValueOnce(okCompile(2)); // original was 2
    const res = await reproduceResumeLatex(
      { images: ['data:image/png;base64,AAAA'], originalPages: 2 },
      fakeProvider(chat),
      compile,
    );

    expect(chat).toHaveBeenCalledTimes(2);
    expect(res.ok).toBe(true);
  });
});
