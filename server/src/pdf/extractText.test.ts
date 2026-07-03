import { describe, it, expect } from 'vitest';
import { DEFAULT_RESUME_TEX } from '@resutex/shared';
import { compileLatex } from '../compile/latex';
import { extractPdfText } from './extractText';

describe('extractPdfText (integration, real pdflatex + pdftotext)', () => {
  it('extracts the visible text of a compiled résumé PDF', async () => {
    const compiled = await compileLatex({ source: DEFAULT_RESUME_TEX, engine: 'pdflatex' });
    expect(compiled.pdf).toBeInstanceOf(Buffer);

    const text = await extractPdfText(compiled.pdf as Buffer);
    expect(text).toContain('Jane Doe');
    expect(text).toContain('Experience');
  }, 45000);
});
