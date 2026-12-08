import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Signed, httpOnly session tokens: `v1.<playerId>.<sessionVersion>.<sig>`.
 * The player id identifies a guest or an account-linked player; bumping
 * players.session_version revokes every outstanding token for that player.
 */

let cachedSecret: Buffer | null = null;

export function sessionSecret(): Buffer {
  if (cachedSecret) return cachedSecret;
  const env = process.env.SESSION_SECRET;
  if (env && env.length >= 32) return (cachedSecret = Buffer.from(env));
  if (process.env.NODE_ENV === 'production' && process.env.DATABASE_URL) {
    throw new Error('SESSION_SECRET (32+ chars) is required in production');
  }
  // Local development: persist a random secret next to the PGlite data.
  const dir = path.join(process.cwd(), '.data');
  const file = path.join(dir, 'session-secret');
  try {
    if (fs.existsSync(file)) return (cachedSecret = fs.readFileSync(file));
    fs.mkdirSync(dir, { recursive: true });
    const s = crypto.randomBytes(48);
    fs.writeFileSync(file, s, { mode: 0o600 });
    return (cachedSecret = s);
  } catch {
    return (cachedSecret = crypto.randomBytes(48));
  }
}

function hmac(data: string, secret = sessionSecret()): string {
  return crypto.createHmac('sha256', secret).update(data).digest('base64url');
}

export function signToken(playerId: string, version: number): string {
  const body = `v1.${playerId}.${version}`;
  return `${body}.${hmac(body)}`;
}

export function verifyToken(token: string | undefined | null): { playerId: string; version: number } | null {
  if (!token || token.length > 200) return null;
  const parts = token.split('.');
  if (parts.length !== 4 || parts[0] !== 'v1') return null;
  const body = parts.slice(0, 3).join('.');
  const expected = hmac(body);
  const a = Buffer.from(parts[3]);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  if (!/^[0-9a-f-]{36}$/.test(parts[1])) return null;
  const version = Number(parts[2]);
  if (!Number.isInteger(version)) return null;
  return { playerId: parts[1], version };
}

export function signValue(value: string): string {
  return `${value}.${hmac(`val:${value}`)}`;
}

export function verifyValue(signed: string | undefined | null): string | null {
  if (!signed) return null;
  const i = signed.lastIndexOf('.');
  if (i < 0) return null;
  const value = signed.slice(0, i);
  const sig = Buffer.from(signed.slice(i + 1));
  const exp = Buffer.from(hmac(`val:${value}`));
  if (sig.length !== exp.length || !crypto.timingSafeEqual(sig, exp)) return null;
  return value;
}

// ---- password hashing (scrypt) ----
export function hashSecret(plain: string): string {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(plain.normalize('NFKC'), salt, 64, { N: 16384, r: 8, p: 1 });
  return `scrypt$${salt.toString('base64url')}$${hash.toString('base64url')}`;
}

export function verifySecret(plain: string, stored: string): boolean {
  const [alg, saltB64, hashB64] = stored.split('$');
  if (alg !== 'scrypt' || !saltB64 || !hashB64) return false;
  const expected = Buffer.from(hashB64, 'base64url');
  const got = crypto.scryptSync(plain.normalize('NFKC'), Buffer.from(saltB64, 'base64url'), expected.length, { N: 16384, r: 8, p: 1 });
  return crypto.timingSafeEqual(expected, got);
}

export function randomCode(groups = 4, len = 4): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(groups * len);
  const chars = [...bytes].map((b) => alphabet[b % alphabet.length]);
  const out: string[] = [];
  for (let i = 0; i < groups; i++) out.push(chars.slice(i * len, i * len + len).join(''));
  return out.join('-');
}
