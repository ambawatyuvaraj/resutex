import { writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { execa } from 'execa';

/**
 * Extract the visible text layer of a PDF the way an ATS would read it.
 *
 * Writes the bytes to a temp file, runs `pdftotext -layout <file> -` (poppler)
 * to stream the text to stdout, and always removes the temp file afterward.
 * `-layout` preserves the on-page column/line order so heading and bullet
 * detection downstream stays faithful to what a human (and an ATS) sees.
 */
export async function extractPdfText(pdf: Buffer): Promise<string> {
  const file = join(tmpdir(), `resutex-ats-${randomUUID()}.pdf`);
  try {
    await writeFile(file, pdf);
    const { stdout } = await execa('pdftotext', ['-layout', file, '-'], {
      stripFinalNewline: false,
    });
    return stdout;
  } finally {
    await rm(file, { force: true });
  }
}
