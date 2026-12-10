/**
 * Seeded show dealing and challenge codes (no server needed).
 *
 * A challenge code packs 48 bits into 10 Crockford base-32 characters:
 *   kind (1 bit: 0 daily, 1 dark match) | show number or seed (20 bits)
 *   | the challenger's tier on each of 7 matches (7 × 3 bits) | 6-bit checksum of the dealt question ids.
 * The checksum lets a friend's page tell whether it dealt the same seven questions.
 */
import { TIERS, type TierKey } from './config';
import { DEFAULT_LAUNCH_DATE, RESET_HOUR_UTC } from './time';

export type ShowKind = 'daily' | 'dark';

/** Show #001 starts at 06:00 GMT on launch day (#000 the day before), and a new show starts every day at 06:00 GMT. */
export const SHOW_EPOCH = Date.parse(`${DEFAULT_LAUNCH_DATE}T00:00:00Z`) + RESET_HOUR_UTC * 3_600_000;
const DAY = 86_400_000;

export function showNumber(now = Date.now()): number {
  return Math.floor((now - SHOW_EPOCH) / DAY) + 1;
}

export function msToNextShow(now = Date.now()): number {
  return SHOW_EPOCH + showNumber(now) * DAY - now;
}

/** mulberry32: small, fast, deterministic. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash(str: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 0x01000193);
  return h >>> 0;
}

export function seedFor(kind: ShowKind, n: number): number {
  return hash(`${kind}:${n}`);
}

export interface Dealable {
  id: string;
  category: string;
  difficulty: number;
}

/** Deals `count` questions from different categories where possible, easiest first. */
export function dealShow<T extends Dealable>(pool: T[], kind: ShowKind, n: number, count = 7): T[] {
  const r = rng(seedFor(kind, n));
  const deck = [...pool].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  const cats = new Set<string>();
  const pick: T[] = [];
  for (const q of deck) if (pick.length < count && !cats.has(q.category)) (cats.add(q.category), pick.push(q));
  for (const q of deck) if (pick.length < count && !pick.includes(q)) pick.push(q);
  return pick.sort((a, b) => a.difficulty - b.difficulty || (a.id < b.id ? -1 : 1));
}

export function dealChecksum(questions: { id: string }[]): number {
  return hash(questions.map((q) => q.id).join('|')) & 63;
}

const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const MAX_N = 1 << 20;
/** XOR-scrambles the 48 payload bits so codes look random rather than starting 0000. */
const MASK = 0x9e3779b97f4an;

export interface Challenge {
  kind: ShowKind;
  n: number;
  tiers: TierKey[];
  check: number;
}

export function encodeChallenge(c: Challenge): string {
  if (c.tiers.length !== 7) throw new Error('A challenge needs exactly 7 matches');
  if (c.n < 0 || c.n >= MAX_N) throw new Error('Show number out of range');
  let v = BigInt(c.kind === 'dark' ? 1 : 0);
  v = (v << 20n) | BigInt(c.n);
  for (const t of c.tiers) v = (v << 3n) | BigInt(TIERS.findIndex((x) => x.key === t));
  v = (v << 6n) | BigInt(c.check & 63);
  v ^= MASK;
  let s = '';
  for (let i = 0; i < 10; i++) {
    s = ALPHABET[Number(v & 31n)] + s;
    v >>= 5n;
  }
  return `${s.slice(0, 5)}-${s.slice(5)}`;
}

/** Returns null for anything that is not a valid code. Forgiving about case, spaces, dashes, I/L/O. */
export function decodeChallenge(input: string): Challenge | null {
  const s = input.toUpperCase().replace(/[\s-]/g, '').replace(/[IL]/g, '1').replace(/O/g, '0');
  if (s.length !== 10) return null;
  let v = 0n;
  for (const ch of s) {
    const i = ALPHABET.indexOf(ch);
    if (i < 0) return null;
    v = (v << 5n) | BigInt(i);
  }
  v ^= MASK;
  const check = Number(v & 63n);
  v >>= 6n;
  const tiers: TierKey[] = [];
  for (let i = 0; i < 7; i++) {
    const t = Number(v & 7n);
    if (t >= TIERS.length) return null;
    tiers.unshift(TIERS[t].key);
    v >>= 3n;
  }
  const n = Number(v & BigInt(MAX_N - 1));
  v >>= 20n;
  if (v > 1n) return null;
  return { kind: v === 1n ? 'dark' : 'daily', n, tiers, check };
}
