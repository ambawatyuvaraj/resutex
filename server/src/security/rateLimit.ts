import type { FastifyReply, FastifyRequest } from 'fastify';

interface Bucket {
  count: number;
  resetAt: number;
}

export interface RateLimitOptions {
  /** Window length in milliseconds. */
  windowMs: number;
  /** Max requests allowed per client per window. */
  max: number;
  /** Message returned with the 429. */
  message?: string;
}

/**
 * Tiny in-process fixed-window rate limiter, keyed by client IP. It blunts the
 * two real abuse vectors for a single-host deployment: brute-forcing the auth
 * routes and draining the admin's paid AI quota through the guest-open AI
 * routes. It is intentionally generous (a real person never trips it) and is a
 * no-op under test so suites stay deterministic.
 *
 * Returns a Fastify preHandler. Each protected route family should get its own
 * limiter instance (its own bucket map).
 */
export function rateLimit({ windowMs, max, message }: RateLimitOptions) {
  const buckets = new Map<string, Bucket>();

  return async function rateLimitPreHandler(request: FastifyRequest, reply: FastifyReply) {
    // No-op in automated tests (unit `test` env and the E2E harness) so suites,
    // which fire many requests from one IP, stay deterministic.
    if (process.env.NODE_ENV === 'test' || process.env.RESUTEX_E2E_ALL_ADMIN === '1') return;

    const now = Date.now();
    const key = request.ip || 'unknown';

    let bucket = buckets.get(key);
    if (!bucket || now >= bucket.resetAt) {
      bucket = { count: 0, resetAt: now + windowMs };
      buckets.set(key, bucket);
    }
    bucket.count += 1;

    if (bucket.count > max) {
      reply.header('Retry-After', String(Math.ceil((bucket.resetAt - now) / 1000)));
      return reply
        .status(429)
        .send({ error: message ?? 'Too many requests. Please slow down and try again shortly.' });
    }

    // Opportunistic cleanup so the map can't grow without bound.
    if (buckets.size > 5000) {
      for (const [k, v] of buckets) {
        if (now >= v.resetAt) buckets.delete(k);
      }
    }
  };
}
