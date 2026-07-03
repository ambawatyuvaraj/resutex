import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { ResumeRepository } from '../db/repository';
import { requireAuth } from '../auth/guards';

const CreateBody = z.object({
  title: z.string().optional(),
  latexSource: z.string().optional(),
  templateId: z.string().optional(),
});

const UpdateBody = z.object({
  title: z.string().optional(),
  latexSource: z.string().optional(),
  templateId: z.string().optional(),
});

/**
 * CRUD for résumés + version history. Every route requires a signed-in user and
 * is scoped to `request.user.id`, so users only ever see their own résumés.
 */
export async function resumeRoutes(app: FastifyInstance, repo: ResumeRepository): Promise<void> {
  app.addHook('preHandler', requireAuth);

  app.get('/resumes', async (request) => repo.list(request.user!.id));

  app.post('/resumes', async (request, reply) => {
    const parsed = CreateBody.safeParse(request.body ?? {});
    if (!parsed.success) {
      return reply.status(400).send({ error: 'Invalid body', issues: parsed.error.issues });
    }
    return reply.status(201).send(repo.create(request.user!.id, parsed.data));
  });

  app.get('/resumes/:id', async (request, reply) => {
    const { id } = request.params as { id: string };
    const found = repo.get(id, request.user!.id);
    if (!found) return reply.status(404).send({ error: 'Not found' });
    return found;
  });

  app.put('/resumes/:id', async (request, reply) => {
    const { id } = request.params as { id: string };
    const parsed = UpdateBody.safeParse(request.body ?? {});
    if (!parsed.success) {
      return reply.status(400).send({ error: 'Invalid body', issues: parsed.error.issues });
    }
    const updated = repo.update(id, request.user!.id, parsed.data);
    if (!updated) return reply.status(404).send({ error: 'Not found' });
    return updated;
  });

  app.delete('/resumes/:id', async (request, reply) => {
    const { id } = request.params as { id: string };
    if (!repo.remove(id, request.user!.id)) return reply.status(404).send({ error: 'Not found' });
    return reply.status(204).send();
  });

  app.get('/resumes/:id/versions', async (request, reply) => {
    const { id } = request.params as { id: string };
    if (!repo.get(id, request.user!.id)) return reply.status(404).send({ error: 'Not found' });
    return repo.listVersions(id, request.user!.id);
  });
}
