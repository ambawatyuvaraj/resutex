import Fastify, { type FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import multipart from '@fastify/multipart';
import fastifyStatic from '@fastify/static';
import { fileURLToPath } from 'node:url';
import { healthRoutes } from './routes/health';
import { compileRoutes } from './routes/compile';
import { resumeRoutes } from './routes/resumes';
import { settingsRoutes } from './routes/settings';
import { aiRoutes } from './routes/ai';
import { importPdfRoutes } from './routes/importPdf';
import { atsRoutes } from './routes/ats';
import { authRoutes } from './routes/auth';
import { createResumeRepository } from './db/repository';
import { createSettingsRepository } from './db/settingsRepository';
import { createUserRepository } from './db/userRepository';
import { createSessionRepository } from './db/sessionRepository';
import { authenticateHook } from './auth/guards';
import { isAllowedOrigin } from './security/cors';
import { applySecurityHeaders } from './security/headers';
import type { DB } from './db/client';
import type { Env } from './ai/providers';

export interface AppOptions {
  db: DB;
  /** Environment used for provider API-key fallback. Defaults to process.env. */
  env?: Env;
  /** Serve the built client (client/dist) on this same origin + apply a strict CSP. */
  serveClient?: boolean;
  /** Override the path to the built client (defaults to <repo>/client/dist). */
  clientDist?: string;
}

/** Builds the Fastify instance with all routes registered. The DB is injected so
 *  the HTTP entrypoint uses the real database and tests use an in-memory one. */
export function buildApp({
  db,
  env = process.env,
  serveClient = false,
  clientDist,
}: AppOptions): FastifyInstance {
  const app = Fastify({
    logger: false,
    bodyLimit: 5 * 1024 * 1024,
    // Single-origin production: the bundled client calls /api/* — strip that
    // prefix so requests reach the same routes the dev Vite proxy targets.
    rewriteUrl(req) {
      const url = req.url ?? '/';
      if (url === '/api' || url === '/api/') return '/';
      return url.startsWith('/api/') ? url.slice(4) : url;
    },
  });
  const resumeRepo = createResumeRepository(db);
  const settingsRepo = createSettingsRepository(db);
  const userRepo = createUserRepository(db);
  const sessionRepo = createSessionRepository(db);

  // Never let the browser or a proxy cache dynamic API responses. Heuristic
  // caching of GETs (résumé list, settings, compiles) is the usual reason a UI
  // shows stale data until you open a fresh/incognito tab.
  app.addHook('onSend', async (_req, reply, payload) => {
    reply.header('Cache-Control', 'no-store, max-age=0');
    // Hardening headers on every response; CSP only when we serve the HTML.
    applySecurityHeaders(reply, { csp: serveClient });
    return payload;
  });

  // Resolve the session cookie into request.user on every request.
  app.decorateRequest('user', null);
  app.addHook('onRequest', authenticateHook(sessionRepo));

  // Cookie-authenticated API: only reflect trusted origins (loopback + private
  // LAN + optional CLIENT_ORIGIN), never arbitrary third-party sites.
  app.register(cors, {
    origin: (origin, cb) => cb(null, isAllowedOrigin(origin)),
    credentials: true,
  });
  app.register(multipart, { limits: { fileSize: 15 * 1024 * 1024 } });
  app.register(healthRoutes);
  app.register(compileRoutes);
  app.register(async (instance) => {
    await authRoutes(instance, userRepo, sessionRepo, env);
  });
  app.register(async (instance) => {
    await resumeRoutes(instance, resumeRepo);
  });
  app.register(async (instance) => {
    await settingsRoutes(instance, settingsRepo, env);
  });
  app.register(async (instance) => {
    await aiRoutes(instance, settingsRepo, env);
  });
  app.register(async (instance) => {
    await importPdfRoutes(instance, settingsRepo, env);
  });
  app.register(async (instance) => {
    await atsRoutes(instance);
  });

  // Production: serve the built SPA from this same origin. No Vite dev server
  // (which would expose raw source), and the app + API share one port/origin.
  if (serveClient) {
    const root = clientDist ?? fileURLToPath(new URL('../../client/dist', import.meta.url));
    app.register(fastifyStatic, { root, prefix: '/', wildcard: false });
    // SPA fallback: serve the shell ONLY for real top-level navigations to
    // extensionless routes. File-ish paths (/.env, /x.json) and non-HTML
    // clients get a clean 404 instead of a misleading 200 + index.html.
    app.setNotFoundHandler((request, reply) => {
      const path = request.url.split('?')[0];
      const acceptsHtml = (request.headers.accept ?? '').includes('text/html');
      const looksLikeFile = /\.[a-z0-9]+$/i.test(path);
      if (request.method === 'GET' && acceptsHtml && !looksLikeFile) {
        return reply.sendFile('index.html');
      }
      return reply.status(404).send({ error: 'Not found' });
    });
  }

  return app;
}
