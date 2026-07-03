import { describe, it, expect } from 'vitest';
import { DEFAULT_RESUME_TEX } from '@resutex/shared';
import { compileLatex } from '../src/compile/latex';

describe('DEFAULT_RESUME_TEX', () => {
  it('compiles cleanly with pdflatex — the first thing users see must never be broken', async () => {
    const result = await compileLatex({
      source: DEFAULT_RESUME_TEX,
      engine: 'pdflatex',
      timeoutMs: 30000,
    });
    expect(result.errors).toEqual([]);
    expect(result.ok).toBe(true);
    expect(result.pages).toBe(1);
  }, 45000);
});
