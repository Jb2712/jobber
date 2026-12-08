import { NextResponse } from 'next/server';
import { getDb } from './db/client';
import { assertSameOrigin, clientIp, requirePlayer } from './request';
import { rateLimit } from './security/rateLimit';
import { PlayError } from './services/plays';
import type { Db } from './db/client';
import type { PlayerRow } from './services/players';

/** Wraps a route handler: origin check, rate limit, player resolution, error mapping. */
export async function handle(req: Request, action: string, limit: number, fn: (ctx: { db: Db; player: PlayerRow; body: Record<string, unknown> }) => Promise<unknown>) {
  try {
    if (req.method !== 'GET' && !(await assertSameOrigin(req))) return NextResponse.json({ error: 'forbidden', message: 'Cross-site request blocked' }, { status: 403 });
    if (process.env.DISABLE_RATE_LIMIT !== 'true' && !rateLimit(`${action}:${await clientIp()}`, limit, 60_000))
      return NextResponse.json({ error: 'rate-limited', message: 'Slow down a moment and try again.' }, { status: 429 });
    let body: Record<string, unknown> = {};
    if (req.method !== 'GET') {
      const text = await req.text();
      if (text.length > 4000) return NextResponse.json({ error: 'too-large', message: 'Request too large' }, { status: 413 });
      body = text ? JSON.parse(text) : {};
      if (typeof body !== 'object' || body === null || Array.isArray(body)) body = {};
    }
    const db = await getDb();
    const player = await requirePlayer(db);
    return NextResponse.json(await fn({ db, player, body }));
  } catch (e) {
    if (e instanceof PlayError) return NextResponse.json({ error: e.code, message: e.message }, { status: e.status });
    if (e instanceof SyntaxError) return NextResponse.json({ error: 'bad-request', message: 'Bad JSON' }, { status: 400 });
    console.error(e);
    return NextResponse.json({ error: 'server', message: 'Something went wrong on our side.' }, { status: 500 });
  }
}

export const int = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) ? v : Number.isInteger(Number(v)) ? Number(v) : -1);
