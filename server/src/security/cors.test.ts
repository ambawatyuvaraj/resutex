import { describe, it, expect, afterEach } from 'vitest';
import { isAllowedOrigin } from './cors';

describe('isAllowedOrigin', () => {
  afterEach(() => {
    delete process.env.CLIENT_ORIGIN;
  });

  it('allows requests with no Origin (same-origin / curl)', () => {
    expect(isAllowedOrigin(undefined)).toBe(true);
  });

  it('allows localhost and loopback on any port', () => {
    expect(isAllowedOrigin('http://localhost:5173')).toBe(true);
    expect(isAllowedOrigin('http://127.0.0.1:8080')).toBe(true);
  });

  it('allows private-LAN origins so the app works across your network', () => {
    expect(isAllowedOrigin('http://192.168.1.77:5173')).toBe(true);
    expect(isAllowedOrigin('http://10.0.0.5:5173')).toBe(true);
    expect(isAllowedOrigin('http://172.16.4.2:5173')).toBe(true);
  });

  it('rejects public / third-party origins', () => {
    expect(isAllowedOrigin('https://evil.example.com')).toBe(false);
    expect(isAllowedOrigin('http://8.8.8.8')).toBe(false);
    // 172.32 is outside the private 172.16–31 block.
    expect(isAllowedOrigin('http://172.32.0.1:5173')).toBe(false);
  });

  it('rejects a malformed Origin', () => {
    expect(isAllowedOrigin('not-a-url')).toBe(false);
  });

  it('allows an explicitly configured production origin', () => {
    process.env.CLIENT_ORIGIN = 'https://resume.example.com';
    expect(isAllowedOrigin('https://resume.example.com')).toBe(true);
    expect(isAllowedOrigin('https://other.example.com')).toBe(false);
  });
});
