import { describe, it, expect, beforeEach } from 'vitest';
import { compileWithCache, clearCompileCache } from './service';

const DOC = String.raw`\documentclass{article}
\begin{document}Cache me.\end{document}`;

beforeEach(() => clearCompileCache());

describe('compileWithCache', () => {
  it('compiles on the first call and serves the cache on the second', async () => {
    const first = await compileWithCache({ source: DOC, engine: 'pdflatex' });
    expect(first.cached).toBe(false);
    expect(first.ok).toBe(true);

    const second = await compileWithCache({ source: DOC, engine: 'pdflatex' });
    expect(second.cached).toBe(true);
    expect(second.pdf?.equals(first.pdf as Buffer)).toBe(true);
  }, 30000);

  it('does not serve the cache when the source changes', async () => {
    await compileWithCache({ source: DOC, engine: 'pdflatex' });
    const other = await compileWithCache({ source: `${DOC}\n% changed`, engine: 'pdflatex' });
    expect(other.cached).toBe(false);
  }, 30000);

  it('keys the cache on the engine as well as the source', async () => {
    await compileWithCache({ source: DOC, engine: 'pdflatex' });
    const xe = await compileWithCache({ source: DOC, engine: 'xelatex', timeoutMs: 40000 });
    expect(xe.cached).toBe(false);
  }, 60000);
});
