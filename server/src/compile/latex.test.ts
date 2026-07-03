import { describe, it, expect } from 'vitest';
import { compileLatex, buildEngineCommand } from './latex';

const MINIMAL = String.raw`\documentclass{article}
\begin{document}
Hello, \textbf{world}.
\end{document}`;

const BROKEN = String.raw`\documentclass{article}
\begin{document}
\thiscommanddoesnotexist
\end{document}`;

const TWO_PAGE = String.raw`\documentclass{article}
\usepackage[margin=2cm]{geometry}
\begin{document}
First page.\newpage Second page.
\end{document}`;

const XELATEX_DOC = String.raw`\documentclass{article}
\begin{document}
Compiled with the XeLaTeX engine.
\end{document}`;

// \loop\iftrue\repeat spins forever — used to prove the timeout guard fires.
const INFINITE = String.raw`\documentclass{article}
\begin{document}
\loop\iftrue\repeat
\end{document}`;

describe('buildEngineCommand', () => {
  it('runs pdflatex with sandbox flags and an output directory', () => {
    const { command, args } = buildEngineCommand('pdflatex', '/tmp/job');
    expect(command).toBe('pdflatex');
    expect(args).toContain('-no-shell-escape');
    expect(args).toContain('-interaction=nonstopmode');
    expect(args).toContain('-file-line-error');
    expect(args).toContain('main.tex');
  });

  it('runs the xelatex engine for engine="xelatex"', () => {
    expect(buildEngineCommand('xelatex', '/tmp/job').command).toBe('xelatex');
  });

  it('runs latexmk with -pdf for engine="latexmk"', () => {
    const { command, args } = buildEngineCommand('latexmk', '/tmp/job');
    expect(command).toBe('latexmk');
    expect(args).toContain('-pdf');
  });

  it('forces shell-escape off in the engine latexmk drives', () => {
    // latexmk is the default engine and reachable by guests; it must not let a
    // \write18 run even if the host texmf.cnf would otherwise allow it.
    const { args } = buildEngineCommand('latexmk', '/tmp/job');
    expect(args.some((a) => a.includes('-no-shell-escape'))).toBe(true);
  });
});

describe('compileLatex (integration, real engine)', () => {
  it('compiles a valid document to a real PDF', async () => {
    const result = await compileLatex({ source: MINIMAL, engine: 'pdflatex' });
    expect(result.ok).toBe(true);
    expect(result.errors).toEqual([]);
    expect(result.pdf).toBeInstanceOf(Buffer);
    expect(result.pdf?.subarray(0, 5).toString('latin1')).toBe('%PDF-');
    expect(result.pages).toBe(1);
  }, 30000);

  it('reports a structured error for an invalid document', async () => {
    const result = await compileLatex({ source: BROKEN, engine: 'pdflatex' });
    expect(result.ok).toBe(false);
    expect(result.errors.length).toBeGreaterThan(0);
    expect(result.errors.map((e) => e.message.toLowerCase()).join(' ')).toContain(
      'undefined control sequence',
    );
  }, 30000);

  it('counts pages for a multi-page document', async () => {
    const result = await compileLatex({ source: TWO_PAGE, engine: 'pdflatex' });
    expect(result.ok).toBe(true);
    expect(result.pages).toBe(2);
  }, 30000);

  it('aborts an infinite loop at the timeout and reports it', async () => {
    const result = await compileLatex({ source: INFINITE, engine: 'pdflatex', timeoutMs: 4000 });
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => /timed out/i.test(e.message))).toBe(true);
  }, 20000);

  it('compiles with the xelatex engine', async () => {
    const result = await compileLatex({ source: XELATEX_DOC, engine: 'xelatex', timeoutMs: 40000 });
    expect(result.ok).toBe(true);
    expect(result.pdf?.subarray(0, 5).toString('latin1')).toBe('%PDF-');
  }, 60000);
});
