import { randomBytes } from 'node:crypto';
import { eq } from 'drizzle-orm';
import type { DB } from './client';
import { sessions, users, type User } from './schema';

const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 30; // 30 days

export function createSessionRepository(db: DB) {
  return {
    /** Create a session for a user and return its opaque token. */
    create(userId: string): string {
      const id = randomBytes(32).toString('hex');
      db.insert(sessions)
        .values({ id, userId, expiresAt: new Date(Date.now() + SESSION_TTL_MS) })
        .run();
      return id;
    },

    /** Resolve a token to its user, or undefined if missing/expired (expired rows are pruned). */
    userForToken(token: string): User | undefined {
      const row = db.select().from(sessions).where(eq(sessions.id, token)).get();
      if (!row) return undefined;
      if (row.expiresAt.getTime() < Date.now()) {
        db.delete(sessions).where(eq(sessions.id, token)).run();
        return undefined;
      }
      return db.select().from(users).where(eq(users.id, row.userId)).get();
    },

    delete(token: string): void {
      db.delete(sessions).where(eq(sessions.id, token)).run();
    },
  };
}

export type SessionRepository = ReturnType<typeof createSessionRepository>;
