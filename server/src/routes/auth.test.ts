import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../app';
import { createDb } from '../db/client';

let app: FastifyInstance;

beforeEach(async () => {
  app = buildApp({ db: createDb(':memory:'), env: {} });
  await app.ready();
});

afterEach(async () => {
  await app.close();
});

const signup = (payload: Record<string, unknown>) =>
  app.inject({ method: 'POST', url: '/auth/signup', payload });

describe('auth routes', () => {
  it('signs up the first user as admin and sets a session cookie', async () => {
    const res = await signup({ username: 'alice', email: 'A@Example.com', password: 'password123' });
    expect(res.statusCode).toBe(201);
    const body = res.json();
    expect(body.user.username).toBe('alice');
    expect(body.user.email).toBe('a@example.com'); // normalised lowercase
    expect(body.user.role).toBe('admin');
    expect(body.user).not.toHaveProperty('passwordHash');
    expect(String(res.headers['set-cookie'])).toContain('resutex_session=');
  });

  it('makes the second user a regular user', async () => {
    await signup({ username: 'alice', email: 'a@example.com', password: 'password123' });
    const res = await signup({ username: 'bob', email: 'b@example.com', password: 'password123' });
    expect(res.json().user.role).toBe('user');
  });

  it('rejects duplicate username or email (409) and weak input (400)', async () => {
    await signup({ username: 'alice', email: 'a@example.com', password: 'password123' });
    expect((await signup({ username: 'alice', email: 'x@example.com', password: 'password123' })).statusCode).toBe(409);
    expect((await signup({ username: 'alX', email: 'a@example.com', password: 'password123' })).statusCode).toBe(409);
    expect((await signup({ username: 'al', email: 'c@example.com', password: 'password123' })).statusCode).toBe(400);
    expect((await signup({ username: 'okname', email: 'd@example.com', password: 'short' })).statusCode).toBe(400);
  });

  it('signs in with username or email + correct password, and rejects bad credentials', async () => {
    await signup({ username: 'carol', email: 'carol@example.com', password: 'password123' });

    const byUser = await app.inject({ method: 'POST', url: '/auth/signin', payload: { login: 'carol', password: 'password123' } });
    expect(byUser.statusCode).toBe(200);
    const byEmail = await app.inject({ method: 'POST', url: '/auth/signin', payload: { login: 'CAROL@example.com', password: 'password123' } });
    expect(byEmail.statusCode).toBe(200);

    const wrong = await app.inject({ method: 'POST', url: '/auth/signin', payload: { login: 'carol', password: 'nope' } });
    expect(wrong.statusCode).toBe(401);
  });

  it('/auth/me reflects the session and signout clears it', async () => {
    const res = await signup({ username: 'dave', email: 'dave@example.com', password: 'password123' });
    const cookie = String(res.headers['set-cookie']).split(';')[0];

    const me = await app.inject({ method: 'GET', url: '/auth/me', headers: { cookie } });
    expect(me.json().user.username).toBe('dave');

    const anon = await app.inject({ method: 'GET', url: '/auth/me' });
    expect(anon.json().user).toBeNull();

    await app.inject({ method: 'POST', url: '/auth/signout', headers: { cookie } });
    const after = await app.inject({ method: 'GET', url: '/auth/me', headers: { cookie } });
    expect(after.json().user).toBeNull(); // session destroyed server-side
  });
});
