import type { FastifyInstance } from 'fastify';
import type { ImportPdfResponse } from '@resutex/shared';
import type { SettingsRepository } from '../db/settingsRepository';
import { resolveProvider, aiErrorMessage, type Env } from '../ai/providers';
import { extractPdfText } from '../pdf/extractText';
import { pdfToImageDataUrls, pdfPageCount } from '../pdf/renderImages';
import { reproduceResumeLatex } from '../ai/reproduce';
import { extractResumeJson } from '../ai/importPdf';
import { renderResumeLatex, MAX_DENSITY } from '../template/render';
import { compileLatex } from '../compile/latex';
import { rateLimit } from '../security/rateLimit';
import type { ResumeJson } from '@resutex/shared';

const compile = (source: string) => compileLatex({ source, engine: 'pdflatex' });

/**
 * Render the structured résumé with the house template, tightening the layout
 * density one step at a time until it fits the original page count (so a 1-page
 * résumé doesn't spill onto a second page in "clean" mode). Deterministic — no AI.
 */
async function renderFitted(json: ResumeJson, originalPages: number | null) {
  let level = 0;
  let source = renderResumeLatex(json, level);
  let result = await compile(source);
  while (
    originalPages != null &&
    originalPages > 0 &&
    result.ok &&
    result.pages != null &&
    result.pages > originalPages &&
    level < MAX_DENSITY
  ) {
    level += 1;
    source = renderResumeLatex(json, level);
    result = await compile(source);
  }
  return { source, result };
}

/**
 * POST /ai/import-pdf — accept an uploaded PDF résumé and turn it into LaTeX.
 *
 * Primary path: reproduce the original faithfully (so the imported résumé LOOKS
 * like the source). Vision providers get rasterised page images; others get the
 * extracted text. If reproduction can't be made to compile, fall back to a
 * structured extract rendered with the house template so import never hard-fails.
 */
export async function importPdfRoutes(
  app: FastifyInstance,
  settingsRepo: SettingsRepository,
  env: Env,
): Promise<void> {
  // Import is the heaviest route (several AI round-trips + compiles per call) and
  // runs on the admin's shared key — keep the per-IP cap tight.
  const limiter = rateLimit({
    windowMs: 60_000,
    max: 10,
    message: 'Too many imports. Please wait a minute and try again.',
  });

  app.post('/ai/import-pdf', { preHandler: limiter }, async (request, reply) => {
    const data = await request.file();
    if (!data) {
      return reply.status(400).send({ error: 'No PDF file uploaded.' });
    }
    const buffer = await data.toBuffer();

    const provider = resolveProvider(settingsRepo.get(), env);
    if (!provider) {
      return reply
        .status(400)
        .send({ error: 'No AI provider configured. Add a free API key in Settings.' });
    }

    // 'clean' rebuilds in the house template; 'faithful' (default) reproduces the original look.
    const mode = (request.query as { mode?: string }).mode === 'clean' ? 'clean' : 'faithful';
    const text = await extractPdfText(buffer);
    // The original's page count — used to hold length in BOTH modes.
    const originalPages = await pdfPageCount(buffer);

    if (mode === 'faithful') {
      try {
        // Vision providers also see the actual pages to match fonts/layout.
        const images = provider.supportsPDF ? await pdfToImageDataUrls(buffer) : undefined;

        // Need at least something to work from.
        if ((!images || images.length === 0) && !text.trim()) {
          return reply.status(400).send({ error: 'Could not read the PDF.' });
        }

        const repro = await reproduceResumeLatex({ images, text, originalPages }, provider, compile);
        if (repro.ok) {
          const response: ImportPdfResponse = {
            source: repro.source,
            ok: true,
            errors: repro.errors,
            warnings: repro.warnings,
          };
          return reply.send(response);
        }
        // Reproduction wouldn't compile — fall through to the structured fallback.
        app.log.warn('PDF reproduction did not compile; falling back to template render');
      } catch (err) {
        app.log.warn({ err }, 'PDF reproduction failed; falling back to template render');
      }
    }

    // Clean mode (and faithful fallback): structured extract + house template,
    // shrunk to fit the original page count. Requires a text layer.
    if (!text.trim()) {
      return reply.status(400).send({ error: 'Could not read any text from the PDF.' });
    }
    try {
      const json = await extractResumeJson(text, provider);
      const { source, result } = await renderFitted(json, originalPages);
      const response: ImportPdfResponse = {
        source,
        ok: result.ok,
        errors: result.errors,
        warnings: result.warnings,
      };
      return reply.send(response);
    } catch (err) {
      return reply.status(502).send({ error: aiErrorMessage(err) });
    }
  });
}
