/**
 * Database access.
 *
 * Production: PostgreSQL (e.g. Neon) through `pg`, configured with DATABASE_URL.
 *   On serverless hosts use the provider's pooled connection string.
 *   TLS certificates are verified; DATABASE_SSL=false turns TLS off (local servers only)
 *   and DATABASE_SSL=no-verify skips verification for providers with private CAs.
 * Local dev & tests: PGlite — real Postgres compiled to WASM, persisted in .data/pglite
 *   (or in memory when PGLITE_DIR=memory://). Same SQL, no external services.
 */
import { MIGRATIONS } from './migrations';

export interface QueryResult<T> {
  rows: T[];
  rowCount: number;
}

export interface Db {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<QueryResult<T>>;
  tx<T>(fn: (db: Db) => Promise<T>): Promise<T>;
  kind: 'pg' | 'pglite';
}

type Global = typeof globalThis & { __jobberDb?: Promise<Db> };
const g = globalThis as Global;

/**
 * Pulls the postgres:// address out of DATABASE_URL. Providers' copy buttons often include extra text
 * (`psql '…'`, `DATABASE_URL="…"`, surrounding quotes); without this, pg treats the value as a relative
 * path and fails with the unhelpful "getaddrinfo ENOTFOUND base".
 */
export function databaseUrlFrom(raw: string): string {
  const m = raw.match(/postgres(?:ql)?:\/\/[^\s'"`]+/);
  if (!m) {
    throw new Error(
      'DATABASE_URL does not contain a postgresql:// address. Paste only the connection string, starting with postgresql:// (see docs/DEPLOY.md).',
    );
  }
  return m[0];
}

async function createPg(url: string): Promise<Db> {
  const { Pool } = await import('pg');
  const pool = new Pool({
    connectionString: url,
    max: Number(process.env.DATABASE_POOL_MAX || 5),
    // Neon's connection strings ask for SCRAM channel binding; pg only does it when told to.
    enableChannelBinding: /[?&]channel_binding=require\b/.test(url),
    ssl: /localhost|127\.0\.0\.1/.test(url) || process.env.DATABASE_SSL === 'false' ? undefined : { rejectUnauthorized: process.env.DATABASE_SSL !== 'no-verify' },
  });
  const wrap = (q: { query: (s: string, p?: unknown[]) => Promise<{ rows: unknown[]; rowCount: number | null }> }): Db['query'] =>
    (async (sql: string, params?: unknown[]) => {
      const r = await q.query(sql, params);
      return { rows: r.rows, rowCount: r.rowCount ?? 0 };
    }) as Db['query'];
  const db: Db = {
    kind: 'pg',
    query: wrap(pool),
    async tx(fn) {
      const client = await pool.connect();
      try {
        await client.query('begin');
        const inner: Db = { kind: 'pg', query: wrap(client), tx: (f) => f(inner) };
        const out = await fn(inner);
        await client.query('commit');
        return out;
      } catch (e) {
        await client.query('rollback').catch(() => {});
        throw e;
      } finally {
        client.release();
      }
    },
  };
  return db;
}

async function createPglite(dir: string): Promise<Db> {
  const { PGlite } = await import('@electric-sql/pglite');
  if (!dir.startsWith('memory://')) {
    const fs = await import('node:fs');
    fs.mkdirSync(dir, { recursive: true });
  }
  const pg = new PGlite(dir);
  await pg.waitReady;
  type Q = { query: (s: string, p?: unknown[]) => Promise<{ rows: unknown[]; affectedRows?: number }> };
  const wrap = (q: Q): Db['query'] =>
    (async (sql: string, params?: unknown[]) => {
      const r = await q.query(sql, params);
      return { rows: r.rows, rowCount: r.affectedRows ?? r.rows.length };
    }) as Db['query'];
  const db: Db = {
    kind: 'pglite',
    query: wrap(pg as unknown as Q),
    tx(fn) {
      return pg.transaction(async (t) => {
        const inner: Db = { kind: 'pglite', query: wrap(t as unknown as Q), tx: (f) => f(inner) };
        return fn(inner);
      });
    },
  };
  // PGlite needs multi-statement migrations through exec().
  (db as Db & { exec?: (s: string) => Promise<unknown> }).exec = (s: string) => pg.exec(s);
  return db;
}

export async function migrate(db: Db): Promise<string[]> {
  await db.query(`create table if not exists schema_migrations (id text primary key, applied_at timestamptz not null default now())`);
  const done = new Set((await db.query<{ id: string }>('select id from schema_migrations')).rows.map((r) => r.id));
  const applied: string[] = [];
  for (const m of MIGRATIONS) {
    if (done.has(m.id)) continue;
    const exec = (db as Db & { exec?: (s: string) => Promise<unknown> }).exec;
    if (exec) await exec(m.sql);
    else await db.query(m.sql);
    await db.query('insert into schema_migrations(id) values ($1)', [m.id]);
    applied.push(m.id);
  }
  return applied;
}

export function createDb(): Promise<Db> {
  const url = process.env.DATABASE_URL;
  if (url) {
    try {
      return createPg(databaseUrlFrom(url));
    } catch (e) {
      return Promise.reject(e);
    }
  }
  // Serverless hosts have a read-only disk, so the local fallback can't work there.
  if (process.env.VERCEL) return Promise.reject(new Error('DATABASE_URL is not set. Add it in the hosting settings (see docs/DEPLOY.md).'));
  return createPglite(process.env.PGLITE_DIR || `${process.cwd()}/.data/pglite`);
}

/** Process-wide database handle; migrates (and seeds a local DB) on first use. */
export function getDb(): Promise<Db> {
  if (!g.__jobberDb) {
    g.__jobberDb = (async () => {
      const db = await createDb();
      if (db.kind === 'pglite' || process.env.MIGRATE_ON_START === 'true') await migrate(db);
      if (db.kind === 'pglite' && process.env.AUTO_SEED !== 'false') {
        const { autoSeedIfEmpty } = await import('../services/seed');
        await autoSeedIfEmpty(db);
      }
      return db;
    })();
    g.__jobberDb.catch(() => {
      g.__jobberDb = undefined;
    });
  }
  return g.__jobberDb;
}

/** For tests: replace the global handle. */
export function setDb(db: Db | undefined) {
  g.__jobberDb = db ? Promise.resolve(db) : undefined;
}
