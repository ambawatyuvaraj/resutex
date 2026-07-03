import { describe, it, expect, vi } from 'vitest';
import type { CompileOutput } from '../compile/latex';
import type { LLMProvider } from './providers';
import { extractLatex, tailorResume } from './tailor';

function okCompile(source = '%PDF'): CompileOutput {
  return {
    ok: true,
    errors: [],
    warnings: [],
    pages: 1,
    durationMs: 1,
    pdf: Buffer.from(source),
    log: '',
  };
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

function fakeProvider(chat: LLMProvider['chat']): LLMProvider {
  return { id: 'x', label: 'X', supportsPDF: false, chat };
}

describe('extractLatex', () => {
  it('pulls LaTeX out of a fenced code block', () => {
    const out = extractLatex('Sure:\n```latex\n\\documentclass{article}\n\\end{document}\n```');
    expect(out).toBe('\\documentclass{article}\n\\end{document}');
  });

  it('pulls from \\documentclass to \\end{document} when unfenced', () => {
    const out = extractLatex('SUMMARY: tightened\n\\documentclass{a}\nbody\n\\end{document}\ntrailing junk');
    expect(out).toBe('\\documentclass{a}\nbody\n\\end{document}');
  });
});

// The flow is two AI passes — draft, then a critical refine — before any
// compile repairs, so a clean tailor makes 2 chat calls.
const DRAFT = 'DRAFT\n\\documentclass{article}\\begin{document}draft\\end{document}';

describe('tailorResume', () => {
  it('drafts then critically refines, returning the refined source + itemised summary', async () => {
    const chat = vi
      .fn()
      .mockResolvedValueOnce(DRAFT)
      .mockResolvedValueOnce(
        'SUMMARY:\n- Quantified two impact bullets\n- Mirrored real JD keywords\n\\documentclass{article}\\begin{document}new\\end{document}',
      );
    const compile = vi.fn().mockResolvedValue(okCompile());

    const result = await tailorResume({ source: 'old', jobDescription: 'JD' }, fakeProvider(chat), compile);

    expect(result.ok).toBe(true);
    expect(result.source).toContain('new'); // refined output, not the draft
    expect(result.summary).toContain('Quantified two impact bullets');
    expect(result.summary).toContain('Mirrored real JD keywords');
    expect(chat).toHaveBeenCalledTimes(2); // draft + refine
    expect(compile).toHaveBeenCalledOnce(); // only the refined doc is compiled
  });

  it('feeds compile errors back and repairs once', async () => {
    const chat = vi
      .fn()
      .mockResolvedValueOnce(DRAFT)
      .mockResolvedValueOnce('SUMMARY: x\n\\documentclass{article}\\badcmd') // refine = broken
      .mockResolvedValueOnce('\\documentclass{article}\\begin{document}fixed\\end{document}');
    const compile = vi.fn().mockResolvedValueOnce(failCompile()).mockResolvedValueOnce(okCompile());

    const result = await tailorResume({ source: 'old' }, fakeProvider(chat), compile);

    expect(result.ok).toBe(true);
    expect(result.source).toContain('fixed');
    expect(chat).toHaveBeenCalledTimes(3); // draft + refine + 1 repair
    expect(compile).toHaveBeenCalledTimes(2);
  });

  it('gives up after the repair budget and reports the errors', async () => {
    const chat = vi.fn().mockResolvedValue('\\documentclass{article}\\stillbad');
    const compile = vi.fn().mockResolvedValue(failCompile());

    const result = await tailorResume({ source: 'old' }, fakeProvider(chat), compile);

    expect(result.ok).toBe(false);
    expect(result.errors.length).toBeGreaterThan(0);
    // draft + refine + MAX_REPAIRS (3) repair attempts
    expect(chat).toHaveBeenCalledTimes(5);
  });

  it('holds the page budget: re-tightens a result that overflows the current page count', async () => {
    // Mirrors the real bug: a 1-page résumé tailored with "match" spilled to 2 pages.
    const chat = vi
      .fn()
      .mockResolvedValueOnce(DRAFT)
      .mockResolvedValueOnce(
        'SUMMARY: tailored\n\\documentclass{article}\\begin{document}two pages worth\\end{document}',
      )
      .mockResolvedValueOnce('\\documentclass{article}\\begin{document}trimmed to fit\\end{document}');
    const compile = vi
      .fn()
      .mockResolvedValueOnce({ ...okCompile(), pages: 2 })
      .mockResolvedValueOnce({ ...okCompile(), pages: 1 });

    const result = await tailorResume(
      { source: 'old', jobDescription: 'JD', lengthTarget: 'match', currentPages: 1 },
      fakeProvider(chat),
      compile,
    );

    expect(chat).toHaveBeenCalledTimes(3); // draft + refine + 1 page-trim
    expect(compile).toHaveBeenCalledTimes(2);
    expect(result.source).toContain('trimmed to fit');
    expect(result.ok).toBe(true);
  });

  it('enforces a one-page target even when the original was longer', async () => {
    const chat = vi
      .fn()
      .mockResolvedValueOnce(DRAFT)
      .mockResolvedValueOnce('SUMMARY: x\n\\documentclass{article}\\begin{document}still two\\end{document}')
      .mockResolvedValueOnce('\\documentclass{article}\\begin{document}now one\\end{document}');
    const compile = vi
      .fn()
      .mockResolvedValueOnce({ ...okCompile(), pages: 2 })
      .mockResolvedValueOnce({ ...okCompile(), pages: 1 });

    const result = await tailorResume(
      { source: 'old', lengthTarget: 'one-page', currentPages: 2 },
      fakeProvider(chat),
      compile,
    );

    expect(chat).toHaveBeenCalledTimes(3);
    expect(result.source).toContain('now one');
  });

  it('does not re-tighten when the result already fits the budget', async () => {
    const chat = vi
      .fn()
      .mockResolvedValue('SUMMARY: ok\n\\documentclass{article}\\begin{document}fits\\end{document}');
    const compile = vi.fn().mockResolvedValue(okCompile()); // pages: 1

    const result = await tailorResume(
      { source: 'old', lengthTarget: 'one-page', currentPages: 1 },
      fakeProvider(chat),
      compile,
    );

    expect(chat).toHaveBeenCalledTimes(2); // draft + refine, no repairs
    expect(compile).toHaveBeenCalledOnce();
    expect(result.ok).toBe(true);
  });

  it('applies no page pressure when the current page count is unknown (back-compat)', async () => {
    const chat = vi
      .fn()
      .mockResolvedValue('SUMMARY: ok\n\\documentclass{article}\\begin{document}long but fine\\end{document}');
    const compile = vi.fn().mockResolvedValue({ ...okCompile(), pages: 3 });

    const result = await tailorResume(
      { source: 'old', lengthTarget: 'match' }, // no currentPages
      fakeProvider(chat),
      compile,
    );

    expect(chat).toHaveBeenCalledTimes(2); // draft + refine
    expect(result.ok).toBe(true);
  });
});
