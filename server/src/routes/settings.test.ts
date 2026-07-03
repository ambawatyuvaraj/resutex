import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../app';
import { createDb } from '../db/client';
import { signUp } from '../test/authHelper';

let app: FastifyInstance;
let adminCookie: string;

beforeEach(async () => {
  app = buildApp({ db: createDb(':memory:'), env: {} });
  await app.ready();
  adminCookie = await signUp(app); // first user → admin
});

afterEach(async () => {
  await app.close();
});

describe('settings routes', () => {
  it('GET returns public settings and never leaks API keys', async () => {
    const res = await app.inject({ method: 'GET', url: '/settings', headers: { cookie: adminCookie } });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body).not.toHaveProperty('apiKeys');
    expect(typeof body.configuredProviders).toBe('object');
    expect(body.activeProvider).toBeTruthy();
  });

  it('admin PUT stores a key and reports the provider configured without echoing the secret', async () => {
    const res = await app.inject({
      method: 'PUT',
      url: '/settings',
      headers: { cookie: adminCookie },
      payload: { activeProvider: 'mistral', apiKeys: { mistral: 'sk-secret' } },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.activeProvider).toBe('mistral');
    expect(body.configuredProviders.mistral).toBe(true);
    expect(JSON.stringify(body)).not.toContain('sk-secret');
  });

  it('PUT merges a partial preferences patch', async () => {
    await app.inject({
      method: 'PUT',
      url: '/settings',
      headers: { cookie: adminCookie },
      payload: { preferences: { applyMode: 'auto' } },
    });
    const res = await app.inject({ method: 'GET', url: '/settings', headers: { cookie: adminCookie } });
    expect(res.json().preferences.applyMode).toBe('auto');
    expect(res.json().preferences.theme).toBe('system');
  });

  it('PUT stores the providerOrder fallback chain', async () => {
    const res = await app.inject({
      method: 'PUT',
      url: '/settings',
      headers: { cookie: adminCookie },
      payload: { providerOrder: ['local', 'groq', 'gemini'] },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().providerOrder).toEqual(['local', 'groq', 'gemini']);
  });

  it('POST /settings/test reports a clear error for an unconfigured provider (no key)', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/settings/test',
      headers: { cookie: adminCookie },
      payload: { provider: 'groq' },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().ok).toBe(false);
    expect(res.json().error).toMatch(/api key/i);
  });

  it('POST /settings/test asks for the server URL when testing local with none set', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/settings/test',
      headers: { cookie: adminCookie },
      payload: { provider: 'local' },
    });
    expect(res.json().ok).toBe(false);
    expect(res.json().error).toMatch(/server url/i);
  });

  it('POST /settings/test is admin-only (403 for a regular user)', async () => {
    const userCookie = await signUp(app, {
      username: 'tester2',
      email: 'tester2@example.com',
      password: 'password123',
    });
    const res = await app.inject({
      method: 'POST',
      url: '/settings/test',
      headers: { cookie: userCookie },
      payload: { provider: 'groq' },
    });
    expect(res.statusCode).toBe(403);
  });

  it('non-admins cannot change settings (403), and signed-out users get 401', async () => {
    const userCookie = await signUp(app, {
      username: 'regular',
      email: 'regular@example.com',
      password: 'password123',
    });
    const forbidden = await app.inject({
      method: 'PUT',
      url: '/settings',
      headers: { cookie: userCookie },
      payload: { apiKeys: { groq: 'sk-x' } },
    });
    expect(forbidden.statusCode).toBe(403);

    const unauth = await app.inject({ method: 'PUT', url: '/settings', payload: {} });
    expect(unauth.statusCode).toBe(401);
  });
});
