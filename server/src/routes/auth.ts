import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { PublicUser } from '@resutex/shared';
import type { UserRepository } from '../db/userRepository';
import type { SessionRepository } from '../db/sessionRepository';
import type { User } from '../db/schema';
import type { Env } from '../ai/providers';
import { hashPassword, verifyPassword } from '../auth/password';
import { serializeSessionCookie, clearSessionCookie, readSessionCookie } from '../auth/cookies';
import { rateLimit } from '../security/rateLimit';

const SignupBody = z.object({
  username: z
    .string()
    .trim()
    .min(3, 'Username must be at least 3 characters.')
    .max(32)
    .regex(/^[a-zA-Z0-9_.-]+$/, 'Username can use letters, numbers, and . _ - only.'),
  email: z.string().trim().toLowerCase().email('Enter a valid email.').max(120),
  password: z.string().min(8, 'Password must be at least 8 characters.').max(200),
});

const SigninBody = z.object({
  login: z.string().trim().min(1),
  password: z.string().min(1),
});

function toPublic(user: User): PublicUser {
  return { id: user.id, username: user.username, email: user.email, role: user.role };
}

export async function authRoutes(
  app: FastifyInstance,
  users: UserRepository,
  sessions: SessionRepository,
  env: Env = process.env,
): Promise<void> {
  // E2E affordance: make every account an admin so admin-gated flows are testable
  // (per-user résumé isolation is by user id, not role, so it still holds).
  const allAdmin = env.RESUTEX_E2E_ALL_ADMIN === '1';

  // Slow down credential-stuffing / brute force on the auth endpoints.
  const authLimiter = rateLimit({
    windowMs: 60_000,
    max: 20,
    message: 'Too many attempts. Please wait a minute and try again.',
  });

  app.post('/auth/signup', { preHandler: authLimiter }, async (request, reply) => {
    const parsed = SignupBody.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: parsed.error.issues[0]?.message ?? 'Invalid sign-up.' });
    }
    const { username, email, password } = parsed.data;
    if (users.findByUsername(username)) {
      return reply.status(409).send({ error: 'That username is taken.' });
    }
    if (users.findByEmail(email)) {
      return reply.status(409).send({ error: 'That email is already registered.' });
    }

    // The very first account to register becomes the admin.
    const role = allAdmin || users.count() === 0 ? 'admin' : 'user';
    const passwordHash = await hashPassword(password);
    const user = users.create({ username, email, passwordHash, role });

    const token = sessions.create(user.id);
    reply.header('set-cookie', serializeSessionCookie(token));
    return reply.status(201).send({ user: toPublic(user) });
  });

  app.post('/auth/signin', { preHandler: authLimiter }, async (request, reply) => {
    const parsed = SigninBody.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: 'Enter your username/email and password.' });
    }
    const { login, password } = parsed.data;
    const user = users.findByUsername(login) ?? users.findByEmail(login.toLowerCase());
    if (!user || !(await verifyPassword(password, user.passwordHash))) {
      return reply.status(401).send({ error: 'Incorrect username/email or password.' });
    }

    const token = sessions.create(user.id);
    reply.header('set-cookie', serializeSessionCookie(token));
    return reply.send({ user: toPublic(user) });
  });

  app.post('/auth/signout', async (request, reply) => {
    const token = readSessionCookie(request.headers.cookie);
    if (token) sessions.delete(token);
    reply.header('set-cookie', clearSessionCookie());
    return reply.status(204).send();
  });

  // Current user (or null) — the client calls this on load to restore the session.
  app.get('/auth/me', async (request, reply) => {
    return reply.send({ user: request.user ? toPublic(request.user) : null });
  });
}
