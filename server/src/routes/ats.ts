import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { compileLatex } from '../compile/latex';
import { extractPdfText } from '../pdf/extractText';
import { analyzeAts } from '../ats';

const AtsBody = z.object({
  source: z.string().min(1),
  jobDescription: z.string().optional(),
});

/**
 * POST /ats/analyze — run the deterministic ATS engine over a résumé.
 *
 * The source is compiled to a PDF and the extracted text is analyzed, because
 * an ATS reads the rendered text rather than the LaTeX. If compilation produces
 * no PDF (e.g. a broken document), we fall back to analyzing the raw source so
 * the caller still gets a parseability signal instead of an error.
 */
export async function atsRoutes(app: FastifyInstance): Promise<void> {
  app.post('/ats/analyze', async (request, reply) => {
    const parsed = AtsBody.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: 'Invalid request', issues: parsed.error.issues });
    }

    try {
      const { source, jobDescription } = parsed.data;
      const compiled = await compileLatex({ source, engine: 'pdflatex' });
      const text = compiled.pdf ? await extractPdfText(compiled.pdf) : source;
      const result = analyzeAts({ text, jobDescription });
      return reply.send(result);
    } catch (err) {
      return reply
        .status(500)
        .send({ error: err instanceof Error ? err.message : 'ATS analysis failed' });
    }
  });
}
