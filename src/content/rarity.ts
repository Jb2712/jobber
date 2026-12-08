/**
 * Estimated rarity.
 *
 * Before any real player data exists, an answer's rarity is an *estimate*
 * built from two independent signals:
 *   1. the editor's judgement (`est` in content), and
 *   2. public attention: average monthly English Wikipedia pageviews for the
 *      answer's article, ranked within the question's own answer pool.
 * An editor's explicit `tier` always wins. Measured player frequency is a
 * separate, later signal (see server/services/rarityReview.ts) and is never
 * applied to an already-published show.
 */
import fs from 'node:fs';
import path from 'node:path';
import type { TierKey } from '../game/config';
import type { ContentQuestion } from './schema';
import { wikiKey, entityKeyOf } from './catalog';

export const SCORING_TIERS: Exclude<TierKey, 'botch'>[] = [
  'jobber',
  'undercard',
  'midcarder',
  'main-eventer',
  'world-champion',
  'hall-of-famer',
];

/** Cumulative share of the (popularity-sorted) pool assigned to each tier. */
const BANDS = [0.12, 0.3, 0.5, 0.7, 0.87, 1.0];

export type Popularity = Record<string, number>;

export function loadPopularity(file = path.join(process.cwd(), 'content', 'popularity.json')): Popularity {
  if (!fs.existsSync(file)) return {};
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

export interface ResolvedTier {
  entityKey: string;
  name: string;
  tier: Exclude<TierKey, 'botch'>;
  source: 'editor' | 'blend' | 'estimate';
  views?: number;
}

function idx(t: TierKey) {
  return SCORING_TIERS.indexOf(t as Exclude<TierKey, 'botch'>);
}

export function resolveTiers(q: Pick<ContentQuestion, 'answers'>, pop: Popularity): ResolvedTier[] {
  const withViews = q.answers
    .map((a, i) => ({ a, i, views: a.wiki ? pop[wikiKey(a.wiki)] : undefined }))
    .filter((x) => typeof x.views === 'number' && x.views >= 0) as { a: (typeof q.answers)[number]; i: number; views: number }[];
  // Most viewed first.
  withViews.sort((x, y) => y.views - x.views);
  const pvIdx = new Map<number, number>();
  const n = withViews.length;
  if (n >= 4) {
    withViews.forEach((x, rank) => {
      const p = (rank + 0.5) / n;
      let t = BANDS.findIndex((b) => p <= b);
      if (x.views >= 250_000) t = Math.min(t, 1);
      else if (x.views >= 100_000) t = Math.min(t, 2);
      if (x.views < 1_500) t = Math.max(t, 4);
      else if (x.views < 4_000) t = Math.max(t, 3);
      pvIdx.set(x.i, t);
    });
  }
  return q.answers.map((a, i) => {
    const entityKey = entityKeyOf(a);
    const views = a.wiki ? pop[wikiKey(a.wiki)] : undefined;
    if (a.tier) return { entityKey, name: a.name, tier: a.tier, source: 'editor', views };
    const e = idx(a.est);
    const p = pvIdx.get(i);
    if (p === undefined) return { entityKey, name: a.name, tier: a.est, source: 'estimate', views };
    const blended = Math.min(5, Math.max(0, Math.round((e + p) / 2 + 0.01)));
    return { entityKey, name: a.name, tier: SCORING_TIERS[blended], source: 'blend', views };
  });
}
