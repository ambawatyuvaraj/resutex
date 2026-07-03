import type { FastifyInstance } from 'fastify';
import { CompileRequestSchema } from '@resutex/shared';
import { compileWithCache } from '../compile/service';

/**
 * POST /compile — compile LaTeX source and return the PDF (base64) + diagnostics.
 * Open to guests: it only operates on the source in the request, no stored data.
 */
export async function compileRoutes(app: FastifyInstance): Promise<void> {
  app.post('/compile', async (request, reply) => {
    const parsed = CompileRequestSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: 'Invalid compile request', issues: parsed.error.issues });
    }

    const result = await compileWithCache(parsed.data);
    return reply.send({
      ok: result.ok,
      errors: result.errors,
      warnings: result.warnings,
      pages: result.pages,
      durationMs: result.durationMs,
      cached: result.cached,
      pdf: result.pdf ? result.pdf.toString('base64') : null,
      log: result.log,
    });
  });
}
