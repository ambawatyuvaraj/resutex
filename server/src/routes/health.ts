import type { FastifyInstance } from 'fastify';

/** Liveness probe used by the client to detect the API and by smoke tests. */
export async function healthRoutes(app: FastifyInstance): Promise<void> {
  app.get('/health', async () => ({ status: 'ok', service: 'resutex-server' }));
}
