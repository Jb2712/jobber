/**
 * Central, data-driven game configuration.
 * Branding, rarity tiers, career milestones and timings all live here so they
 * can be tuned (or the product renamed) without touching gameplay code.
 */

export const BRAND = {
  name: 'JOBBER',
  nameTitle: 'Jobber',
  slogan: 'Everyone starts as a jobber',
  tagline: 'Earn your main event.',
  shortPitch: '7 questions · 25 seconds each · rarer answers earn a bigger push',
  description:
    'A free daily wrestling trivia game. Seven questions, the same for everyone. Obvious answers keep you in the opener; obscure ones earn your main event.',
  /** Set NEXT_PUBLIC_SITE_URL for a custom domain; on Vercel the project's own address is used otherwise. */
  url: (
    process.env.NEXT_PUBLIC_SITE_URL ||
    (process.env.NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL}`
      : 'http://localhost:3000')
  ).replace(/\/$/, ''),
  contactEmail: process.env.NEXT_PUBLIC_CONTACT_EMAIL || '',
  /** Search engines stay out until ALLOW_INDEXING=true (a soft launch: the site works for anyone with the link). */
  indexable: process.env.ALLOW_INDEXING === 'true',
  disclaimer:
    'JOBBER is an independent, unofficial fan project. It is not affiliated with, endorsed by or connected to WWE or any other wrestling promotion. All trademarks belong to their respective owners.',
} as const;

/** Names for each part of the site, in wrestling terms. */
export const MODES = {
  daily: { name: "Today's Show", short: 'Today', path: '/' },
  practice: { name: 'Dark Matches', short: 'Dark Matches', path: '/dark-matches' },
  archive: { name: 'The Tape Library', short: 'Tape Library', path: '/tape-library' },
  leagues: { name: 'Your Promotion', short: 'Promotion', path: '/promotion' },
  stats: { name: 'Career Record', short: 'Career', path: '/career' },
  rankings: { name: 'Power Rankings', short: 'Rankings', path: '/rankings' },
  trophies: { name: 'Trophy Cabinet', short: 'Trophies', path: '/trophies' },
} as const;

export const QUESTIONS_PER_SHOW = 7;
export const QUESTION_SECONDS = 25;
/** Pre-roll before the clock starts (the "bell" countdown). */
export const PREROLL_SECONDS = 3;
/** Server tolerance for network latency on the deadline. */
export const DEADLINE_GRACE_MS = 1500;
export const MAX_ATTEMPTS_PER_QUESTION = 25;
export const MAX_ANSWER_LENGTH = 60;

export type TierKey =
  | 'botch'
  | 'jobber'
  | 'undercard'
  | 'midcarder'
  | 'main-eventer'
  | 'world-champion'
  | 'hall-of-famer';

export interface Tier {
  key: TierKey;
  name: string;
  points: number;
  /** Short line shown on reveal. */
  call: string;
  /** Colour used for the tier chip (paired with an icon shape, never colour alone). */
  color: string;
  /** Text colour that passes contrast on `color`. */
  ink: string;
  /** Emoji square for the spoiler-free share grid. */
  square: string;
  /** Icon shape id, rendered by <TierIcon>. */
  /** Plain-language rarity of the ANSWER (never a judgement of the wrestler). */
  pick: string;
  icon: 'x' | 'bar1' | 'bar2' | 'bar3' | 'star' | 'belt' | 'crown';
}

/** Ordered from worst to best. */
export const TIERS: Tier[] = [
  { key: 'botch', pick: 'No answer', name: 'Botch', points: 0, call: 'Nothing landed.', color: '#4A4F60', ink: '#F3EBDD', square: '⬛', icon: 'x' },
  { key: 'jobber', pick: 'Most popular pick', name: 'Jobber', points: 10, call: 'Everybody said that one.', color: '#8C8476', ink: '#14141A', square: '⬜', icon: 'bar1' },
  { key: 'undercard', pick: 'Popular pick', name: 'Undercard', points: 25, call: 'On the card. Barely.', color: '#5C86B8', ink: '#14141A', square: '🟦', icon: 'bar2' },
  { key: 'midcarder', pick: 'Solid pick', name: 'Midcarder', points: 45, call: 'Solid hand.', color: '#4FA36B', ink: '#14141A', square: '🟩', icon: 'bar3' },
  { key: 'main-eventer', pick: 'Uncommon pick', name: 'Main Eventer', points: 65, call: 'Top of the card.', color: '#E08A3C', ink: '#14141A', square: '🟧', icon: 'star' },
  { key: 'world-champion', pick: 'Rare pick', name: 'World Champion', points: 85, call: 'Gold around the waist.', color: '#E3B95C', ink: '#14141A', square: '🟨', icon: 'belt' },
  { key: 'hall-of-famer', pick: 'Deep cut', name: 'Hall of Famer', points: 100, call: 'A deep, deep cut.', color: '#B52B38', ink: '#F3EBDD', square: '🟥', icon: 'crown' },
];

export const TIER_BY_KEY: Record<TierKey, Tier> = Object.fromEntries(TIERS.map((t) => [t.key, t])) as Record<TierKey, Tier>;
export const SCORING_TIER_KEYS = TIERS.filter((t) => t.points > 0).map((t) => t.key);
export const MAX_SCORE = QUESTIONS_PER_SHOW * TIER_BY_KEY['hall-of-famer'].points;

export function tierIndex(key: TierKey): number {
  return TIERS.findIndex((t) => t.key === key);
}

export type ArenaKey = 'gym' | 'hall' | 'arena' | 'tv' | 'stadium';

export interface Milestone {
  key: ArenaKey;
  /** Career rank title. */
  rank: string;
  /** Venue name shown in the scene. */
  venue: string;
  /** One-line flavour for the venue. */
  flavour: string;
  threshold: number;
  /** Crowd density (0..1) at the start and end of this stage. */
  crowd: [number, number];
}

export const MILESTONES: Milestone[] = [
  { key: 'gym', rank: 'Independent Wrestler', venue: 'The Warehouse Gym', flavour: 'Folding chairs, one bare bulb, eleven fans.', threshold: 0, crowd: [0.08, 0.35] },
  { key: 'hall', rank: 'Developmental Prospect', venue: 'Union Hall', flavour: 'Bingo on Tuesdays. Wrestling on Fridays.', threshold: 150, crowd: [0.3, 0.7] },
  { key: 'arena', rank: 'Television Superstar', venue: 'The Civic Arena', flavour: 'Your first night under real lights.', threshold: 300, crowd: [0.45, 0.85] },
  { key: 'tv', rank: 'Main Event Attraction', venue: 'Prime Time Live', flavour: 'Pyro, ramp, millions watching at home.', threshold: 450, crowd: [0.6, 0.95] },
  { key: 'stadium', rank: 'World Champion', venue: 'The Showcase Stadium', flavour: 'Seventy thousand people. One belt.', threshold: 600, crowd: [0.75, 1] },
];

export const PERFECT_SHOW = MAX_SCORE;

export function milestoneFor(score: number): Milestone {
  let m = MILESTONES[0];
  for (const ms of MILESTONES) if (score >= ms.threshold) m = ms;
  return m;
}

export function milestoneIndex(score: number): number {
  return MILESTONES.indexOf(milestoneFor(score));
}

export function nextMilestone(score: number): Milestone | null {
  return MILESTONES.find((m) => m.threshold > score) ?? null;
}

/** 0..1 progress within the current stage (used to grow the crowd). */
export function stageProgress(score: number): number {
  const i = milestoneIndex(score);
  const lo = MILESTONES[i].threshold;
  const hi = MILESTONES[i + 1]?.threshold ?? MAX_SCORE;
  if (hi <= lo) return 1;
  return Math.max(0, Math.min(1, (score - lo) / (hi - lo)));
}

/** Minimum genuine samples before measured answer percentages are shown. */
export const MIN_SAMPLE_FOR_PERCENTAGES = Number(process.env.MIN_SAMPLE_FOR_PERCENTAGES || 50);

export const CATEGORIES = {
  championships: 'Championships',
  wrestlemania: 'WrestleMania',
  'royal-rumble': 'Royal Rumble',
  history: 'Wrestling History',
  'tag-teams': 'Tag Teams',
  factions: 'Factions & Stables',
  finishers: 'Finishers',
  'video-games': 'Video Games',
  'attitude-era': 'Attitude Era',
  'ruthless-aggression': 'Ruthless Aggression',
  'pg-era': 'PG Era',
  'modern-wwe': 'Modern WWE',
  womens: "Women's Wrestling",
  nxt: 'NXT',
  ecw: 'ECW Brand',
  managers: 'Managers',
  'hall-of-fame': 'Hall of Fame',
  stipulations: 'Match Stipulations',
  events: 'Premium Live Events',
  personalities: 'Personalities',
} as const;
export type CategoryKey = keyof typeof CATEGORIES;

/** Themed Dark Match cards. */
export const THEMES = {
  'attitude-era': { name: 'Attitude Era', blurb: '1997–2002. Crash TV, catchphrases, chaos.' },
  wrestlemania: { name: 'WrestleMania', blurb: 'The Showcase of the Immortals.' },
  'ruthless-aggression': { name: 'Ruthless Aggression', blurb: '2002–2008. The brand split years.' },
  'royal-rumble': { name: 'Royal Rumble', blurb: 'Thirty entrants. Over the top rope.' },
  championships: { name: 'Championships', blurb: 'Gold, reigns and lineages.' },
  'video-games': { name: 'Video Games', blurb: 'Cartridges, discs and cover stars.' },
  nxt: { name: 'NXT', blurb: 'From Full Sail to the big time.' },
  'modern-wwe': { name: 'Modern WWE', blurb: '2016 to now.' },
  womens: { name: "Women's Wrestling", blurb: 'From the Fabulous Moolah to the main event.' },
  factions: { name: 'Factions & Tag Teams', blurb: 'Strength in numbers.' },
} as const;
export type ThemeKey = keyof typeof THEMES;
