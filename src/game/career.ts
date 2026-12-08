/**
 * Career Record kept on the player's device (or their Claude account in the demo).
 * Pure logic: recording finished shows, streaks and trophy unlocks.
 */
import { ACHIEVEMENTS, HISTORY_CATEGORIES, type Achievement, type AchievementStats } from './achievements';
import { TIERS, type TierKey } from './config';

export type ShowMode = 'daily' | 'dark' | 'challenge';

/** A challenger's result, from their challenge code. */
export interface Rival {
  tiers: TierKey[];
  score: number;
  mismatch: boolean;
}

export interface MatchResult {
  status: 'correct' | 'timeout' | 'skipped';
  tier: TierKey;
  points: number;
  answer: string | null;
}

export interface Career {
  v: 1;
  shows: number;
  daily: number;
  dark: number;
  challenges: number;
  challengeWins: number;
  best: number;
  total: number;
  tiers: Record<TierKey, number>;
  historyCorrect: number;
  /** Today's Show results by show number: score and tier string (one character per match). */
  days: Record<string, { score: number; t: string }>;
  /** The latest Today's Show, so its results can be shown again. Also guards against replaying it. */
  lastDaily: { n: number; results: MatchResult[]; rival?: Rival } | null;
  trophies: Record<string, string>;
}

/** Achievements that need features the standalone demo does not have. */
export const DEMO_EXCLUDED_TROPHIES = ['tape-collector', 'tag-partner'];

export function blankCareer(): Career {
  return {
    v: 1,
    shows: 0,
    daily: 0,
    dark: 0,
    challenges: 0,
    challengeWins: 0,
    best: 0,
    total: 0,
    tiers: Object.fromEntries(TIERS.map((t) => [t.key, 0])) as Record<TierKey, number>,
    historyCorrect: 0,
    days: {},
    lastDaily: null,
    trophies: {},
  };
}

/** Accepts stored data of unknown shape; anything unusable gives a blank career. */
export function parseCareer(raw: unknown): Career {
  const base = blankCareer();
  if (!raw || typeof raw !== 'object' || (raw as Career).v !== 1) return base;
  const c = raw as Partial<Career>;
  const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? x : 0);
  return {
    ...base,
    shows: num(c.shows),
    daily: num(c.daily),
    dark: num(c.dark),
    challenges: num(c.challenges),
    challengeWins: num(c.challengeWins),
    best: num(c.best),
    total: num(c.total),
    historyCorrect: num(c.historyCorrect),
    tiers: Object.fromEntries(TIERS.map((t) => [t.key, num(c.tiers?.[t.key])])) as Record<TierKey, number>,
    days: c.days && typeof c.days === 'object' ? c.days : {},
    lastDaily: c.lastDaily && Array.isArray(c.lastDaily.results) ? c.lastDaily : null,
    trophies: c.trophies && typeof c.trophies === 'object' ? c.trophies : {},
  };
}

export function streaks(days: Record<string, unknown>, today: number): { current: number; longest: number } {
  const ns = Object.keys(days).map(Number).filter(Number.isFinite).sort((a, b) => a - b);
  let longest = 0;
  let run = 0;
  let prev: number | null = null;
  for (const n of ns) {
    run = prev !== null && n === prev + 1 ? run + 1 : 1;
    longest = Math.max(longest, run);
    prev = n;
  }
  const current = prev !== null && (prev === today || prev === today - 1) ? run : 0;
  return { current, longest };
}

export interface FinishedShow {
  mode: ShowMode;
  /** Show number for daily shows. */
  n: number;
  results: MatchResult[];
  categories: string[];
  /** For challenges: did the player beat the challenger's score? */
  won?: boolean;
  rival?: Rival;
}

/**
 * Adds a finished show to the career and returns the trophies it unlocked.
 * Mutates `c`. `today` is the current show number, `nowIso` the unlock timestamp.
 */
export function recordShow(c: Career, show: FinishedShow, today: number, nowIso: string): Achievement[] {
  const score = show.results.reduce((s, r) => s + r.points, 0);
  c.shows++;
  c.total += score;
  c.best = Math.max(c.best, score);
  if (show.mode === 'daily') {
    c.daily++;
    c.days[String(show.n)] = { score, t: show.results.map((r) => String(TIERS.findIndex((t) => t.key === r.tier))).join('') };
    c.lastDaily = { n: show.n, results: show.results, ...(show.rival ? { rival: show.rival } : {}) };
  } else if (show.mode === 'dark') c.dark++;
  if (show.rival) {
    c.challenges++;
    if (show.won) c.challengeWins++;
  }
  show.results.forEach((r, i) => {
    c.tiers[r.tier]++;
    if (r.status === 'correct' && HISTORY_CATEGORIES.includes(show.categories[i])) c.historyCorrect++;
  });

  const s = statsFor(c, today, show.results);
  const unlocked: Achievement[] = [];
  for (const a of ACHIEVEMENTS) {
    if (DEMO_EXCLUDED_TROPHIES.includes(a.key) || c.trophies[a.key]) continue;
    if (a.test(s)) {
      c.trophies[a.key] = nowIso;
      unlocked.push(a);
    }
  }
  return unlocked;
}

export function statsFor(c: Career, today: number, last?: MatchResult[]): AchievementStats {
  const st = streaks(c.days, today);
  return {
    showsCompleted: c.shows,
    dailyCompleted: c.daily,
    currentStreak: st.current,
    longestStreak: st.longest,
    bestScore: c.best,
    lastScore: last ? last.reduce((s, r) => s + r.points, 0) : 0,
    lastAllCorrect: !!last && last.length > 0 && last.every((r) => r.status === 'correct'),
    lastFirstTier: last?.[0]?.status === 'correct' ? last[0].tier : null,
    hallOfFamerAnswers: c.tiers['hall-of-famer'],
    historyCorrect: c.historyCorrect,
    archiveCompleted: 0,
    practiceCompleted: c.dark,
    leagues: 0,
  };
}
