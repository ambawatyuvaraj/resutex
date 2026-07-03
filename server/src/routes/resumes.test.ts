import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../app';
import { createDb } from '../db/client';
import { signUp } from '../test/authHelper';

let app: FastifyInstance;
let cookie: string;

beforeEach(async () => {
  app = buildApp({ db: createDb(':memory:') });
  await app.ready();
  cookie = await signUp(app);
});

afterEach(async () => {
  await app.close();
});

describe('résumé CRUD routes', () => {
  it('requires authentication', async () => {
    expect((await app.inject({ method: 'GET', url: '/resumes' })).statusCode).toBe(401);
    expect((await app.inject({ method: 'POST', url: '/resumes', payload: {} })).statusCode).toBe(401);
  });

  it('creates and lists résumés', async () => {
    const create = await app.inject({
      method: 'POST',
      url: '/resumes',
      headers: { cookie },
      payload: { title: 'My CV' },
    });
    expect(create.statusCode).toBe(201);
    const created = create.json();
    expect(created.id).toBeTruthy();
    expect(created.title).toBe('My CV');

    const list = await app.inject({ method: 'GET', url: '/resumes', headers: { cookie } });
    expect(list.statusCode).toBe(200);
    expect(list.json()).toHaveLength(1);
  });

  it('gets a résumé and 404s for a missing id', async () => {
    const created = (
      await app.inject({ method: 'POST', url: '/resumes', headers: { cookie }, payload: {} })
    ).json();
    const got = await app.inject({ method: 'GET', url: `/resumes/${created.id}`, headers: { cookie } });
    expect(got.statusCode).toBe(200);
    expect(got.json().latexSource).toContain('\\documentclass');

    const missing = await app.inject({ method: 'GET', url: '/resumes/nope', headers: { cookie } });
    expect(missing.statusCode).toBe(404);
  });

  it('updates a résumé and records a version', async () => {
    const created = (
      await app.inject({
        method: 'POST',
        url: '/resumes',
        headers: { cookie },
        payload: { latexSource: 'v1' },
      })
    ).json();
    const put = await app.inject({
      method: 'PUT',
      url: `/resumes/${created.id}`,
      headers: { cookie },
      payload: { latexSource: 'v2' },
    });
    expect(put.statusCode).toBe(200);
    expect(put.json().latexSource).toBe('v2');

    const versions = await app.inject({
      method: 'GET',
      url: `/resumes/${created.id}/versions`,
      headers: { cookie },
    });
    expect(versions.json()).toHaveLength(1);
    expect(versions.json()[0].latexSource).toBe('v1');
  });

  it('deletes a résumé', async () => {
    const created = (
      await app.inject({ method: 'POST', url: '/resumes', headers: { cookie }, payload: {} })
    ).json();
    const del = await app.inject({
      method: 'DELETE',
      url: `/resumes/${created.id}`,
      headers: { cookie },
    });
    expect(del.statusCode).toBe(204);
    expect(
      (await app.inject({ method: 'GET', url: `/resumes/${created.id}`, headers: { cookie } }))
        .statusCode,
    ).toBe(404);
  });

  it('isolates résumés between users', async () => {
    // User A creates a résumé.
    const mine = (
      await app.inject({
        method: 'POST',
        url: '/resumes',
        headers: { cookie },
        payload: { title: 'A secret CV' },
      })
    ).json();

    // User B signs in (second account → regular user) with a fresh session.
    const cookieB = await signUp(app, {
      username: 'userb',
      email: 'b@example.com',
      password: 'password123',
    });

    // B sees an empty list and cannot read/update/delete A's résumé.
    expect((await app.inject({ method: 'GET', url: '/resumes', headers: { cookie: cookieB } })).json()).toHaveLength(0);
    expect(
      (await app.inject({ method: 'GET', url: `/resumes/${mine.id}`, headers: { cookie: cookieB } }))
        .statusCode,
    ).toBe(404);
    expect(
      (
        await app.inject({
          method: 'PUT',
          url: `/resumes/${mine.id}`,
          headers: { cookie: cookieB },
          payload: { title: 'Hacked' },
        })
      ).statusCode,
    ).toBe(404);
    expect(
      (await app.inject({ method: 'DELETE', url: `/resumes/${mine.id}`, headers: { cookie: cookieB } }))
        .statusCode,
    ).toBe(404);

    // A still owns it, untouched.
    const stillMine = await app.inject({
      method: 'GET',
      url: `/resumes/${mine.id}`,
      headers: { cookie },
    });
    expect(stillMine.json().title).toBe('A secret CV');
  });
});
