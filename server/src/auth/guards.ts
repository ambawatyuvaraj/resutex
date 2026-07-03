import type { FastifyRequest, preHandlerHookHandler } from 'fastify';
import type { SessionRepository } from '../db/sessionRepository';
import type { User } from '../db/schema';
import { readSessionCookie } from './cookies';

declare module 'fastify' {
  interface FastifyRequest {
    /** The signed-in user, populated from the session cookie on every request. */
    user: User | null;
  }
}

/** onRequest hook: resolve the session cookie to request.user (or null). */
export function authenticateHook(sessions: SessionRepository) {
  return async (request: FastifyRequest): Promise<void> => {
    const token = readSessionCookie(request.headers.cookie);
    request.user = token ? (sessions.userForToken(token) ?? null) : null;
  };
}

/** Block the request unless someone is signed in. */
export const requireAuth: preHandlerHookHandler = async (request, reply) => {
  if (!request.user) {
    return reply.status(401).send({ error: 'Sign in to continue.' });
  }
};

/** Block the request unless the signed-in user is an admin. */
export const requireAdmin: preHandlerHookHandler = async (request, reply) => {
  if (!request.user) return reply.status(401).send({ error: 'Sign in to continue.' });
  if (request.user.role !== 'admin') {
    return reply.status(403).send({ error: 'Admin access required.' });
  }
};
