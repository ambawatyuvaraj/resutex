import { eq, or, sql } from 'drizzle-orm';
import type { DB } from './client';
import { users, type User, type NewUser } from './schema';

export interface CreateUserInput {
  username: string;
  email: string;
  passwordHash: string;
  role: 'admin' | 'user';
}

export function createUserRepository(db: DB) {
  return {
    /** Total number of accounts — used to make the first registrant the admin. */
    count(): number {
      const row = db.select({ n: sql<number>`count(*)` }).from(users).get();
      return row?.n ?? 0;
    },

    create(input: CreateUserInput): User {
      return db
        .insert(users)
        .values(input as NewUser)
        .returning()
        .get();
    },

    findById(id: string): User | undefined {
      return db.select().from(users).where(eq(users.id, id)).get();
    },

    findByUsername(username: string): User | undefined {
      return db.select().from(users).where(eq(users.username, username)).get();
    },

    findByEmail(email: string): User | undefined {
      return db.select().from(users).where(eq(users.email, email)).get();
    },

    /** Look up by username OR email — sign-in accepts either. */
    findByLogin(login: string): User | undefined {
      return db
        .select()
        .from(users)
        .where(or(eq(users.username, login), eq(users.email, login)))
        .get();
    },
  };
}

export type UserRepository = ReturnType<typeof createUserRepository>;
