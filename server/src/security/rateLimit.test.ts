import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { rateLimit } from './rateLimit';

/** Minimal FastifyReply stand-in that records what the handler did. */
function fakeReply() {
  const reply = {
    statusCode: 200,
    headers: {} as Record<string, string>,
    body: undefined as unknown,
    header(k: string, v: string) {
      this.headers[k] = v;
      return this;
    },
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    send(payload: unknown) {
      this.body = payload;
      return this;
    },
  };
  return reply;
}

const req = (ip: string) => ({ ip }) as FastifyRequest;
const run = (limiter: ReturnType<typeof rateLimit>, ip: string) => {
  const reply = fakeReply();
  return limiter(req(ip), reply as unknown as FastifyReply).then(() => reply);
};

describe('rateLimit', () => {
  const original = process.env.NODE_ENV;
  beforeEach(() => {
    process.env.NODE_ENV = 'development';
  });
  afterEach(() => {
    process.env.NODE_ENV = original;
  });

  it('allows requests up to the max, then returns 429', async () => {
    const limiter = rateLimit({ windowMs: 60_000, max: 2 });
    expect((await run(limiter, '203.0.113.5')).statusCode).toBe(200);
    expect((await run(limiter, '203.0.113.5')).statusCode).toBe(200);
    const blocked = await run(limiter, '203.0.113.5');
    expect(blocked.statusCode).toBe(429);
    expect(blocked.headers['Retry-After']).toBeDefined();
  });

  it('tracks limits per client IP independently', async () => {
    const limiter = rateLimit({ windowMs: 60_000, max: 1 });
    expect((await run(limiter, '198.51.100.1')).statusCode).toBe(200);
    // A different IP gets its own fresh bucket.
    expect((await run(limiter, '198.51.100.2')).statusCode).toBe(200);
  });

  it('is disabled under test NODE_ENV so suites stay deterministic', async () => {
    process.env.NODE_ENV = 'test';
    const limiter = rateLimit({ windowMs: 60_000, max: 1 });
    for (let i = 0; i < 5; i += 1) {
      expect((await run(limiter, '203.0.113.9')).statusCode).toBe(200);
    }
  });
});
