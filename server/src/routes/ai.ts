import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { SettingsRepository } from '../db/settingsRepository';
import { resolveProvider, aiErrorMessage, type Env } from '../ai/providers';
import { tailorResume } from '../ai/tailor';
import { compileLatex } from '../compile/latex';
import { rateLimit } from '../security/rateLimit';

const TailorBody = z.object({
  source: z.string().min(1),
  jobDescription: z.string().optional(),
  instructions: z.string().optional(),
  lengthTarget: z.enum(['one-page', 'two-pages', 'match', 'condense']).optional(),
  currentPages: z.number().int().positive().nullish(),
});

export async function aiRoutes(
  app: FastifyInstance,
  settingsRepo: SettingsRepository,
  env: Env,
): Promise<void> {
  // Guests share the admin's AI key — cap per-IP so it can't be scripted to
  // drain the quota or run up the bill.
  const limiter = rateLimit({
    windowMs: 60_000,
    max: 30,
    message: 'Too many AI requests. Please wait a minute and try again.',
  });

  app.post('/ai/tailor', { preHandler: limiter }, async (request, reply) => {
    const parsed = TailorBody.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: 'Invalid request', issues: parsed.error.issues });
    }

    const provider = resolveProvider(settingsRepo.get(), env);
    if (!provider) {
      return reply
        .status(400)
        .send({ error: 'No AI provider configured. Add a free API key in Settings.' });
    }

    try {
      const result = await tailorResume(parsed.data, provider, (src) =>
        compileLatex({ source: src, engine: 'pdflatex' }),
      );
      return reply.send(result);
    } catch (err) {
      return reply.status(502).send({ error: aiErrorMessage(err) });
    }
  });
}
