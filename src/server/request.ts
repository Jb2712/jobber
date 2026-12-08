/**
 * Request context for route handlers and server components:
 * resolves (or lazily creates) the current player from the signed cookie.
 */
import { cookies, headers } from 'next/headers';
import { getDb, type Db } from './db/client';
import { signToken, verifyToken } from './security/session';
import { createPlayer, getPlayer, touchPlayer, type PlayerRow } from './services/players';

export const SESSION_COOKIE = 'jobber_session';
const ONE_YEAR = 60 * 60 * 24 * 400;

export async function cookieOptions() {
  const h = await headers();
  const proto = h.get('x-forwarded-proto') ?? (process.env.NODE_ENV === 'production' ? 'https' : 'http');
  return { httpOnly: true, sameSite: 'lax' as const, secure: proto === 'https', path: '/', maxAge: ONE_YEAR };
}

/** Returns the current player or null without creating one (safe for GET/server components). */
export async function currentPlayer(db?: Db): Promise<PlayerRow | null> {
  const jar = await cookies();
  const tok = verifyToken(jar.get(SESSION_COOKIE)?.value);
  if (!tok) return null;
  const d = db ?? (await getDb());
  const p = await getPlayer(d, tok.playerId);
  if (!p || p.session_version !== tok.version) return null;
  return p;
}

/** Returns the current player, creating a guest (and setting the cookie) if needed. Route handlers only. */
export async function requirePlayer(db?: Db): Promise<PlayerRow> {
  const d = db ?? (await getDb());
  const existing = await currentPlayer(d);
  if (existing) {
    touchPlayer(d, existing.id).catch(() => {});
    return existing;
  }
  const p = await createPlayer(d);
  await setSession(p);
  return p;
}

export async function setSession(p: Pick<PlayerRow, 'id' | 'session_version'>) {
  const jar = await cookies();
  jar.set(SESSION_COOKIE, signToken(p.id, p.session_version), await cookieOptions());
}

export async function clearSession() {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
}

export async function clientIp(): Promise<string> {
  const h = await headers();
  return (h.get('x-forwarded-for')?.split(',')[0] || h.get('x-real-ip') || 'local').trim();
}

/** Reject cross-site state-changing requests (defence in depth on top of SameSite cookies). */
export async function assertSameOrigin(req: Request): Promise<boolean> {
  const origin = req.headers.get('origin');
  if (!origin) return true; // same-origin fetches from older browsers / server tools
  const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host');
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}
