/**
 * "Did you mean …?" for answers the matcher couldn't place (a misspelling, or a surname alone).
 *
 * Suggestions come from EVERY name in the game (right and wrong answers to every question, plus
 * known non-answers) and never look at the current question, so the same typing gets the same
 * suggestion on any question: it helps with spelling without revealing whether a name is correct.
 * Choosing a suggestion submits it as a normal answer.
 */
import { editDistance, type NameSet } from './matcher';
import { compact, normalize } from './normalize';

interface Entry {
  key: string;
  canonical: string;
  /** What to offer for a whole-name match: the alias the player was heading for, unless it is just a spelling variant. */
  display: string;
  flat: string;
  /** Words of 4+ letters in a multi-word name, so "Orton" or "Michales" can find the full name. */
  words: string[];
}

export interface DidYouMeanIndex {
  entries: Entry[];
}

/** Merges name sets by entity, so a wrestler who appears in many questions is offered once. */
export function buildDidYouMeanIndex(sets: NameSet[]): DidYouMeanIndex {
  const byKey = new Map<string, { canonical: string; names: Set<string> }>();
  for (const s of sets) {
    const e = byKey.get(s.entityKey) ?? { canonical: s.canonical, names: new Set<string>() };
    e.names.add(s.canonical);
    s.names.forEach((n) => e.names.add(n));
    byKey.set(s.entityKey, e);
  }
  const entries: Entry[] = [];
  for (const [key, { canonical, names }] of byKey) {
    const canonFlat = compact(normalize(canonical));
    const seen = new Set<string>();
    for (const name of names) {
      const norm = normalize(name);
      const flat = compact(norm);
      if (flat.length < 3 || seen.has(flat)) continue;
      seen.add(flat);
      const parts = norm.split(' ');
      const words = parts.length > 1 ? parts.map(compact).filter((w) => w.length >= 4) : [];
      const display = flat === canonFlat || editDistance(flat, canonFlat, 2) <= 2 ? canonical : name;
      entries.push({ key, canonical, display, flat, words });
    }
  }
  return { entries };
}

/** Typos tolerated for this many letters. Looser than the matcher, which accepts answers outright. */
function tolerance(len: number): number {
  if (len < 4) return 0;
  if (len <= 5) return 1;
  if (len <= 8) return 2;
  if (len <= 13) return 3;
  return 4;
}

/**
 * The names the player probably meant: every name tied for closest, up to `limit`, A to Z. Empty when
 * nothing is close, or when the input is so vague (a common first name, say) that more than `limit` tie.
 */
export function didYouMean(input: string, index: DidYouMeanIndex, limit = 3): string[] {
  const flat = compact(normalize(input));
  const tol = tolerance(flat.length);
  if (!tol) return [];
  const best = new Map<string, { score: number; display: string; canonical: string }>();
  for (const e of index.entries) {
    let score = Infinity;
    let display = e.display;
    // The whole name, within the tolerance of both the input and the name itself.
    const max = Math.min(tol, tolerance(e.flat.length));
    if (max > 0 || e.flat === flat) {
      const d = editDistance(flat, e.flat, max);
      if (d <= max) score = d;
      // Typed an alias exactly (one that fits several people, say): offer the full names.
      if (d === 0) display = e.canonical;
    }
    // One word of a longer name ranks just behind a whole-name match.
    if (score > 0) {
      for (const w of e.words) {
        const wmax = Math.min(tol, tolerance(w.length));
        const d = editDistance(flat, w, wmax);
        if (d <= wmax && d + 0.5 < score) {
          score = d + 0.5;
          display = e.canonical;
        }
      }
    }
    if (score === Infinity) continue;
    const prev = best.get(e.key);
    if (!prev || score < prev.score) best.set(e.key, { score, display, canonical: e.canonical });
  }
  if (!best.size) return [];
  const top = Math.min(...[...best.values()].map((b) => b.score));
  const tied = [...best.values()].filter((b) => b.score === top);
  // Two people offered under one shared alias would be no help: use their full names.
  const shared = new Set(tied.map((b) => b.display).filter((d, i, all) => all.indexOf(d) !== i));
  const names = [...new Set(tied.map((b) => (shared.has(b.display) ? b.canonical : b.display)))].sort((a, b) => a.localeCompare(b));
  return names.length > limit ? [] : names;
}
