import { describe, expect, it } from 'vitest';
import { dealShow, dealChecksum, decodeChallenge, encodeChallenge, showNumber, msToNextShow, SHOW_EPOCH } from '@/game/challenge';
import type { TierKey } from '@/game/config';

const pool = Array.from({ length: 40 }, (_, i) => ({ id: `q${String(i).padStart(2, '0')}`, category: `c${i % 9}`, difficulty: (i % 5) + 1 }));

describe('show numbers', () => {
  it('starts at show 1 on the epoch and rolls over at midnight UTC', () => {
    expect(showNumber(SHOW_EPOCH)).toBe(1);
    expect(showNumber(SHOW_EPOCH + 86_400_000 - 1)).toBe(1);
    expect(showNumber(SHOW_EPOCH + 86_400_000)).toBe(2);
    expect(msToNextShow(SHOW_EPOCH + 1000)).toBe(86_400_000 - 1000);
  });
});

describe('dealShow', () => {
  it('is deterministic, independent of pool order, and varied by seed', () => {
    const a = dealShow(pool, 'daily', 5).map((q) => q.id);
    const b = dealShow([...pool].reverse(), 'daily', 5).map((q) => q.id);
    expect(a).toEqual(b);
    expect(a).toHaveLength(7);
    expect(new Set(a).size).toBe(7);
    expect(dealShow(pool, 'daily', 6).map((q) => q.id)).not.toEqual(a);
    expect(dealShow(pool, 'dark', 5).map((q) => q.id)).not.toEqual(a);
  });

  it('prefers different categories and sorts easiest first', () => {
    const show = dealShow(pool, 'dark', 1234);
    expect(new Set(show.map((q) => q.category)).size).toBe(7);
    const d = show.map((q) => q.difficulty);
    expect([...d].sort((x, y) => x - y)).toEqual(d);
  });
});

describe('challenge codes', () => {
  const tiers: TierKey[] = ['jobber', 'botch', 'hall-of-famer', 'midcarder', 'undercard', 'world-champion', 'main-eventer'];

  it('round-trips', () => {
    const check = dealChecksum(dealShow(pool, 'dark', 987654));
    const code = encodeChallenge({ kind: 'dark', n: 987654, tiers, check });
    expect(code).toMatch(/^[0-9A-Z]{5}-[0-9A-Z]{5}$/);
    expect(decodeChallenge(code)).toEqual({ kind: 'dark', n: 987654, tiers, check });
    expect(decodeChallenge(code.toLowerCase().replace('-', ' '))).toEqual({ kind: 'dark', n: 987654, tiers, check });
    expect(decodeChallenge(encodeChallenge({ kind: 'daily', n: 3, tiers, check: 0 }))?.kind).toBe('daily');
    // The preview show is #000.
    expect(decodeChallenge(encodeChallenge({ kind: 'daily', n: 0, tiers, check: 0 }))?.n).toBe(0);
  });

  it('rejects junk', () => {
    expect(decodeChallenge('')).toBeNull();
    expect(decodeChallenge('hello')).toBeNull();
    expect(decodeChallenge('UUUUU-UUUUU')).toBeNull();
    expect(decodeChallenge('ZZZZZ-ZZZZZ')).toBeNull();
  });
});
