import { describe, expect, it } from 'vitest';
import { blankCareer, parseCareer, recordShow, streaks, type MatchResult } from '@/game/career';

const hit = (tier: MatchResult['tier'], points: number): MatchResult => ({ status: 'correct', tier, points, answer: 'x' });
const miss: MatchResult = { status: 'timeout', tier: 'botch', points: 0, answer: null };

describe('streaks', () => {
  it('counts consecutive show numbers and keeps the current run alive until a day is missed', () => {
    expect(streaks({ 1: 0, 2: 0, 3: 0, 5: 0 }, 5)).toEqual({ current: 1, longest: 3 });
    expect(streaks({ 1: 0, 2: 0, 3: 0 }, 4)).toEqual({ current: 3, longest: 3 });
    expect(streaks({ 1: 0, 2: 0, 3: 0 }, 5)).toEqual({ current: 0, longest: 3 });
    expect(streaks({}, 5)).toEqual({ current: 0, longest: 0 });
  });
});

describe('recordShow', () => {
  it('updates totals, tier counts and daily history, and unlocks trophies once', () => {
    const c = blankCareer();
    const results = [hit('hall-of-famer', 100), miss, hit('jobber', 10), miss, miss, miss, miss];
    const first = recordShow(c, { mode: 'daily', n: 3, results, categories: ['hall-of-fame', 'nxt', 'nxt', 'nxt', 'nxt', 'nxt', 'nxt'] }, 3, '2026-12-10T00:00:00Z');
    expect(c).toMatchObject({ shows: 1, daily: 1, best: 110, total: 110, historyCorrect: 1 });
    expect(c.tiers['hall-of-famer']).toBe(1);
    expect(c.tiers.botch).toBe(5);
    expect(c.days['3']).toEqual({ score: 110, t: '6010000' });
    expect(c.lastDaily?.n).toBe(3);
    expect(first.map((a) => a.key).sort()).toEqual(['first-match', 'opening-statement']);
    const again = recordShow(c, { mode: 'dark', n: 0, results, categories: Array(7).fill('nxt') }, 3, '2026-12-10T00:00:00Z');
    expect(again).toEqual([]);
    expect(c.dark).toBe(1);
  });

  it('never awards trophies the demo cannot support', () => {
    const c = blankCareer();
    recordShow(c, { mode: 'challenge', n: 0, results: Array(7).fill(hit('jobber', 10)), categories: Array(7).fill('nxt'), won: true, rival: { tiers: Array(7).fill('botch'), score: 0, mismatch: false } }, 1, 'now');
    expect(c.challengeWins).toBe(1);
    expect(c.trophies['tag-partner']).toBeUndefined();
    expect(c.trophies['clean-finish']).toBe('now');
  });
});

describe('parseCareer', () => {
  it('falls back to a blank career for junk and cleans bad numbers', () => {
    expect(parseCareer(null)).toEqual(blankCareer());
    expect(parseCareer({ v: 2 })).toEqual(blankCareer());
    const c = parseCareer({ v: 1, shows: -4, best: 'lots', tiers: { jobber: 3 } });
    expect(c.shows).toBe(0);
    expect(c.best).toBe(0);
    expect(c.tiers.jobber).toBe(3);
    expect(c.tiers.botch).toBe(0);
  });
});
