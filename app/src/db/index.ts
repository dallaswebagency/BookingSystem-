import path from 'node:path';
import fs from 'node:fs';
import * as schema from './schema';

// Postgres when DATABASE_URL is set (production), otherwise an embedded Postgres (PGlite) in ./data
// so the app runs with zero setup. Migrations in ./drizzle run once at start-up.

type Db = import('drizzle-orm/node-postgres').NodePgDatabase<typeof schema>;
const g = globalThis as unknown as { __cbDb?: Promise<Db> };

async function open(): Promise<Db> {
  const migrationsFolder = path.join(process.cwd(), 'drizzle');
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (url) {
    const { Pool } = await import('pg');
    const { drizzle } = await import('drizzle-orm/node-postgres');
    const { migrate } = await import('drizzle-orm/node-postgres/migrator');
    const db = drizzle(new Pool({ connectionString: url, max: process.env.VERCEL ? 3 : 10 }), { schema });
    await migrate(db, { migrationsFolder });
    return db;
  }
  if (process.env.VERCEL) throw new Error('Set DATABASE_URL: Vercel has no disk for the built-in database. Add Neon Postgres from Vercel > Storage.');
  const { PGlite } = await import('@electric-sql/pglite');
  const { drizzle } = await import('drizzle-orm/pglite');
  const { migrate } = await import('drizzle-orm/pglite/migrator');
  const dir = process.env.PGLITE_DIR || path.join(process.cwd(), 'data', 'pglite');
  fs.mkdirSync(dir, { recursive: true });
  const db = drizzle(new PGlite(dir), { schema });
  await migrate(db, { migrationsFolder });
  return db as unknown as Db;
}

export function getDb(): Promise<Db> {
  if (!g.__cbDb) g.__cbDb = open().catch((e) => { g.__cbDb = undefined; throw e; });
  return g.__cbDb;
}

export { schema };
