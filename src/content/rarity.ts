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
      // Absolute guard rails: household names never count as deep cuts, obscure pages never as obvious.
      if (x.views >= 2_500_000) t = Math.min(t, 1);
      else if (x.views >= 1_000_000) t = Math.min(t, 2);
      if (x.views < 20_000) t = Math.max(t, 4);
      else if (x.views < 60_000) t = Math.max(t, 3);
      pvIdx.set(x.i, t);
    });
  }
  const out: ResolvedTier[] = q.answers.map((a, i) => {
    const entityKey = entityKeyOf(a);
    const views = a.wiki ? pop[wikiKey(a.wiki)] : undefined;
    if (a.tier) return { entityKey, name: a.name, tier: a.tier, source: 'editor', views };
    const e = idx(a.est);
    const p = pvIdx.get(i);
    if (p === undefined) return { entityKey, name: a.name, tier: a.est, source: 'estimate', views };
    // Real-world recognition (page views) outweighs the editor's guess two to one.
    const blended = Math.min(5, Math.max(0, Math.round((e + 2 * p) / 3)));
    return { entityKey, name: a.name, tier: SCORING_TIERS[blended], source: 'blend', views };
  });
  // Every question must offer a 100-point deep cut: the least-known answer (by page views)
  // is promoted to Hall of Famer unless an editor pinned its tier.
  if (!out.some((t) => t.tier === 'hall-of-famer')) {
    const cands = out.filter((t) => t.source !== 'editor' && typeof t.views === 'number').sort((x, y) => x.views! - y.views!);
    if (cands[0]) cands[0].tier = 'hall-of-famer';
  }
  return out;
}
