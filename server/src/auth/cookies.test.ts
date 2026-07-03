import { describe, it, expect, afterEach } from 'vitest';
import { serializeSessionCookie, clearSessionCookie, readSessionCookie, SESSION_COOKIE } from './cookies';

describe('session cookie', () => {
  afterEach(() => {
    delete process.env.COOKIE_SECURE;
  });

  it('is HttpOnly and SameSite=Lax', () => {
    const cookie = serializeSessionCookie('tok123');
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Lax');
    expect(cookie).toContain(`${SESSION_COOKIE}=tok123`);
  });

  it('adds Secure only when COOKIE_SECURE=1 (TLS), omits it over plain HTTP', () => {
    process.env.COOKIE_SECURE = '1';
    expect(serializeSessionCookie('t')).toContain('; Secure');
    expect(clearSessionCookie()).toContain('; Secure');

    delete process.env.COOKIE_SECURE;
    expect(serializeSessionCookie('t')).not.toContain('Secure');
    expect(clearSessionCookie()).not.toContain('Secure');
  });

  it('round-trips through readSessionCookie', () => {
    const token = 'abc.def-123';
    const header = serializeSessionCookie(token).split(';')[0]; // "name=value"
    expect(readSessionCookie(header)).toBe(token);
  });

  it('returns undefined when the cookie is absent', () => {
    expect(readSessionCookie('other=1; foo=bar')).toBeUndefined();
    expect(readSessionCookie(undefined)).toBeUndefined();
  });
});
