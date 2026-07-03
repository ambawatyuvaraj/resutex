import type { FastifyInstance } from 'fastify';

/**
 * Sign up a user and return the session cookie value for use in inject().
 * The FIRST user created in a fresh in-memory DB becomes the admin.
 */
export async function signUp(
  app: FastifyInstance,
  opts: { username?: string; email?: string; password?: string } = {},
): Promise<string> {
  const res = await app.inject({
    method: 'POST',
    url: '/auth/signup',
    payload: {
      username: opts.username ?? 'tester',
      email: opts.email ?? 'tester@example.com',
      password: opts.password ?? 'password123',
    },
  });
  const setCookie = res.headers['set-cookie'];
  const raw = Array.isArray(setCookie) ? setCookie[0] : setCookie;
  // "resutex_session=abc; HttpOnly; ..." → "resutex_session=abc"
  return String(raw).split(';')[0];
}
