import { writeFile, readFile, rm, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { execa } from 'execa';

export interface RenderImagesOptions {
  /** Cap the number of pages rasterised (résumés rarely exceed this). */
  maxPages?: number;
  /** Rasterisation resolution in DPI — high enough to read fonts/spacing. */
  dpi?: number;
}

/**
 * Rasterise a PDF's pages to PNG `data:` URLs using poppler's `pdftoppm`.
 *
 * These feed a vision model so it can reproduce the résumé's real layout
 * (fonts, headers, spacing) rather than guess from text alone. Pages and
 * resolution are capped to bound the request payload. Temp files are always
 * cleaned up.
 */
export async function pdfToImageDataUrls(
  pdf: Buffer,
  { maxPages = 4, dpi = 150 }: RenderImagesOptions = {},
): Promise<string[]> {
  const dir = join(tmpdir(), `resutex-img-${randomUUID()}`);
  const file = join(dir, 'in.pdf');
  const prefix = join(dir, 'page');
  try {
    await execa('mkdir', ['-p', dir]);
    await writeFile(file, pdf);
    await execa('pdftoppm', [
      '-png',
      '-r',
      String(dpi),
      '-f',
      '1',
      '-l',
      String(maxPages),
      file,
      prefix,
    ]);

    // pdftoppm writes page-1.png, page-2.png, … — collect and sort by page number.
    const names = (await readdir(dir))
      .filter((n) => n.startsWith('page') && n.endsWith('.png'))
      .sort((a, b) => pageNum(a) - pageNum(b));

    const urls: string[] = [];
    for (const name of names) {
      const bytes = await readFile(join(dir, name));
      urls.push(`data:image/png;base64,${bytes.toString('base64')}`);
    }
    return urls;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

function pageNum(filename: string): number {
  const m = filename.match(/-(\d+)\.png$/);
  return m ? Number(m[1]) : 0;
}

/**
 * Count a PDF's pages via poppler's `pdfinfo`. Works regardless of whether the
 * provider supports vision, so even text-only imports can hold the page budget.
 * Returns null if the count can't be read.
 */
export async function pdfPageCount(pdf: Buffer): Promise<number | null> {
  const file = join(tmpdir(), `resutex-pages-${randomUUID()}.pdf`);
  try {
    await writeFile(file, pdf);
    const { stdout } = await execa('pdfinfo', [file]);
    const m = stdout.match(/^Pages:\s*(\d+)/m);
    return m ? Number(m[1]) : null;
  } catch {
    return null;
  } finally {
    await rm(file, { force: true });
  }
}
