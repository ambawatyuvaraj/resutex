import { describe, it, expect } from 'vitest';
import type { FastifyReply } from 'fastify';
import { applySecurityHeaders, CONTENT_SECURITY_POLICY } from './headers';

function fakeReply() {
  const headers: Record<string, string> = {};
  const reply = {
    header(k: string, v: string) {
      headers[k] = v;
      return this;
    },
  };
  return { reply: reply as unknown as FastifyReply, headers };
}

describe('applySecurityHeaders', () => {
  it('sets hardening headers on every response', () => {
    const { reply, headers } = fakeReply();
    applySecurityHeaders(reply);
    expect(headers['X-Content-Type-Options']).toBe('nosniff');
    expect(headers['X-Frame-Options']).toBe('DENY');
    expect(headers['Referrer-Policy']).toBe('no-referrer');
    expect(headers['Cross-Origin-Opener-Policy']).toBe('same-origin');
    expect(headers['Cross-Origin-Resource-Policy']).toBe('same-origin');
    expect(headers['Permissions-Policy']).toContain('geolocation=()');
  });

  it('omits CSP by default (dev) and adds it when serving the client', () => {
    const dev = fakeReply();
    applySecurityHeaders(dev.reply);
    expect(dev.headers['Content-Security-Policy']).toBeUndefined();

    const prod = fakeReply();
    applySecurityHeaders(prod.reply, { csp: true });
    expect(prod.headers['Content-Security-Policy']).toBe(CONTENT_SECURITY_POLICY);
  });

  it('CSP forbids inline/eval scripts and framing', () => {
    expect(CONTENT_SECURITY_POLICY).toContain("script-src 'self'");
    expect(CONTENT_SECURITY_POLICY).not.toContain('unsafe-eval');
    // scripts must not allow inline (styles may; scripts may not)
    expect(CONTENT_SECURITY_POLICY).not.toContain("script-src 'self' 'unsafe-inline'");
    expect(CONTENT_SECURITY_POLICY).toContain("frame-ancestors 'none'");
    expect(CONTENT_SECURITY_POLICY).toContain("object-src 'none'");
  });
});
