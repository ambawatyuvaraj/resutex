import { describe, it, expect, beforeEach } from 'vitest';
import { createDb } from './client';
import { createResumeRepository } from './repository';
import { createUserRepository } from './userRepository';

let repo: ReturnType<typeof createResumeRepository>;
let userId: string;
let otherUserId: string;

beforeEach(() => {
  const db = createDb(':memory:');
  repo = createResumeRepository(db);
  const users = createUserRepository(db);
  userId = users.create({ username: 'owner', email: 'owner@x.com', passwordHash: 'h', role: 'admin' }).id;
  otherUserId = users.create({ username: 'other', email: 'other@x.com', passwordHash: 'h', role: 'user' }).id;
});

describe('resume repository', () => {
  it('creates a résumé with the default source and lists it', () => {
    const created = repo.create(userId);
    expect(created.id).toBeTruthy();
    expect(created.latexSource).toContain('\\documentclass');
    expect(created.title).toBe('Untitled résumé');

    const all = repo.list(userId);
    expect(all).toHaveLength(1);
    expect(all[0].id).toBe(created.id);
  });

  it('gets a résumé by id and returns undefined for a missing one', () => {
    const created = repo.create(userId, { title: 'My CV', latexSource: 'hello' });
    expect(repo.get(created.id, userId)?.title).toBe('My CV');
    expect(repo.get('nope', userId)).toBeUndefined();
  });

  it('updates a résumé and snapshots the previous source as a version', () => {
    const created = repo.create(userId, { latexSource: 'v1' });
    const updated = repo.update(created.id, userId, { latexSource: 'v2' });
    expect(updated?.latexSource).toBe('v2');

    const versions = repo.listVersions(created.id, userId);
    expect(versions).toHaveLength(1);
    expect(versions[0].latexSource).toBe('v1');
  });

  it('does not snapshot a version when the source is unchanged', () => {
    const created = repo.create(userId, { latexSource: 'same' });
    repo.update(created.id, userId, { title: 'Renamed' });
    expect(repo.listVersions(created.id, userId)).toHaveLength(0);
  });

  it('deletes a résumé and cascades its versions', () => {
    const created = repo.create(userId, { latexSource: 'a' });
    repo.update(created.id, userId, { latexSource: 'b' });

    expect(repo.remove(created.id, userId)).toBe(true);
    expect(repo.get(created.id, userId)).toBeUndefined();
    expect(repo.listVersions(created.id, userId)).toHaveLength(0);
    expect(repo.remove('nope', userId)).toBe(false);
  });

  it('strictly isolates résumés per user', () => {
    const mine = repo.create(userId, { title: 'Mine' });

    // The other user can neither see, read, update, nor delete it.
    expect(repo.list(otherUserId)).toHaveLength(0);
    expect(repo.get(mine.id, otherUserId)).toBeUndefined();
    expect(repo.update(mine.id, otherUserId, { title: 'Hacked' })).toBeUndefined();
    expect(repo.listVersions(mine.id, otherUserId)).toHaveLength(0);
    expect(repo.remove(mine.id, otherUserId)).toBe(false);

    // The owner's résumé is untouched.
    expect(repo.get(mine.id, userId)?.title).toBe('Mine');
  });
});
