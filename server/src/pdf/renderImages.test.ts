import { describe, it, expect } from 'vitest';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pdfToImageDataUrls, pdfPageCount } from './renderImages';

const AWS_PDF = join(__dirname, '../../../Resume_AWS.pdf');

describe('pdfToImageDataUrls', () => {
  it('rasterises every page of a 2-page PDF to PNG data URLs', async () => {
    const pdf = await readFile(AWS_PDF);
    const urls = await pdfToImageDataUrls(pdf, { dpi: 80 });

    expect(urls).toHaveLength(2);
    for (const url of urls) {
      expect(url.startsWith('data:image/png;base64,')).toBe(true);
      expect(url.length).toBeGreaterThan(1000);
    }
  });

  it('honours the maxPages cap', async () => {
    const pdf = await readFile(AWS_PDF);
    const urls = await pdfToImageDataUrls(pdf, { dpi: 80, maxPages: 1 });
    expect(urls).toHaveLength(1);
  });
});

describe('pdfPageCount', () => {
  it('counts the pages of a PDF', async () => {
    const pdf = await readFile(AWS_PDF);
    expect(await pdfPageCount(pdf)).toBe(2);
  });
});
