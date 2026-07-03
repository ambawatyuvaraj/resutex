import Database from 'better-sqlite3';
import { drizzle, type BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import * as schema from './schema';

export type DB = BetterSQLite3Database<typeof schema>;

const HERE = dirname(fileURLToPath(import.meta.url));
const MIGRATIONS_DIR = join(HERE, '..', '..', 'drizzle');

/** Open a SQLite database (file path or ':memory:'), apply migrations, return a typed client. */
export function createDb(file: string): DB {
  const sqlite = new Database(file);
  sqlite.pragma('journal_mode = WAL');
  sqlite.pragma('foreign_keys = ON');
  const db = drizzle(sqlite, { schema });
  migrate(db, { migrationsFolder: MIGRATIONS_DIR });
  return db;
}

const DB_FILE = process.env.DATABASE_FILE ?? join(HERE, '..', '..', 'dev.db');

/** Process-wide database used by the running server. */
export const db = createDb(DB_FILE);
export { schema };
