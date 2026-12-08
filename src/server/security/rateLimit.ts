import type { Db } from '../db/client';

/**
 * Two layers:
 *  - in-memory sliding window (cheap, per server instance) for hot paths like answer submission;
 *  - database-backed counts (consistent across serverless instances) for creation actions.
 */
type Bucket = number[];
const g = globalThis as typeof globalThis & { __jobberRl?: Map<string, Bucket> };
const buckets: Map<string, number[]> = (g.__jobberRl ??= new Map());

export function rateLimit(key: string, limit: number, windowMs: number): boolean {
  if (process.env.DISABLE_RATE_LIMIT === 'true') return true;
  const now = Date.now();
  const b = (buckets.get(key) ?? []).filter((t) => now - t < windowMs);
  if (b.length >= limit) {
    buckets.set(key, b);
    return false;
  }
  b.push(now);
  buckets.set(key, b);
  if (buckets.size > 20_000) {
    for (const [k, v] of buckets) if (!v.length || now - v[v.length - 1] > 3_600_000) buckets.delete(k);
  }
  return true;
}

export async function dbRateLimit(db: Db, actor: string, action: string, limit: number, windowSeconds: number): Promise<boolean> {
  if (process.env.DISABLE_RATE_LIMIT === 'true') return true;
  const r = await db.query<{ n: string }>(
    `select count(*)::text as n from action_log where actor = $1 and action = $2 and created_at > now() - ($3 || ' seconds')::interval`,
    [actor, action, String(windowSeconds)],
  );
  if (Number(r.rows[0]?.n ?? 0) >= limit) return false;
  await db.query(`insert into action_log (actor, action) values ($1, $2)`, [actor, action]);
  return true;
}
