/**
 * As-you-type name suggestions for the answer box.
 *
 * Suggestions come from EVERY name in the game (right and wrong answers alike), so they help
 * with spelling without revealing which names are correct for the current question.
 * Prefix matches rank first, then word-prefix matches, then close spellings (typos).
 */
import { editDistance, type NameSet } from './matcher';
import { compact, normalize } from './normalize';

interface Entry {
  key: string;
  canonical: string;
  name: string;
  /** What to offer: the alias the player is typing, or the canonical name if the alias is just a spelling variant. */
  display: string;
  /** Tag teams and pairings rank below singles unless the player types "&" or "and". */
  team: boolean;
  norm: string;
  flat: string;
  /** Offsets in `flat` where each word starts. */
  starts: number[];
}

export interface SuggestIndex {
  entries: Entry[];
}

export interface Suggestion {
  entityKey: string;
  /** Text to put in the answer box (the spelling the player was heading for). */
  value: string;
  /** The display name of the wrestler, team, event or game. */
  canonical: string;
}

/** Merges name sets by entity, so the same wrestler appearing in many questions is listed once. */
export function buildSuggestIndex(sets: NameSet[]): SuggestIndex {
  const byKey = new Map<string, { canonical: string; names: Set<string> }>();
  for (const s of sets) {
    const e = byKey.get(s.entityKey) ?? { canonical: s.canonical, names: new Set<string>() };
    e.names.add(s.canonical);
    s.names.forEach((n) => e.names.add(n));
    byKey.set(s.entityKey, e);
  }
  const entries: Entry[] = [];
  for (const [key, { canonical, names }] of byKey) {
    const seen = new Set<string>();
    for (const name of names) {
      const norm = normalize(name);
      if (norm.length < 2 || seen.has(norm)) continue;
      seen.add(norm);
      const words = norm.split(' ');
      const starts: number[] = [];
      let at = 0;
      for (const w of words) {
        starts.push(at);
        at += w.length;
      }
      const flat = compact(norm);
      const canonFlat = compact(normalize(canonical));
      // "Brett Hart" or "Shawn Micheals" are matching aids, not names to suggest.
      const display = flat === canonFlat || editDistance(flat, canonFlat, 2) <= 2 ? canonical : name;
      entries.push({ key, canonical, name, display, team: /&|\band\b/i.test(canonical), norm, flat, starts });
    }
  }
  return { entries };
}

/** Typos tolerated for a typed prefix of this many letters. */
function tolerance(len: number): number {
  if (len < 4) return 0;
  if (len < 8) return 1;
  return 2;
}

export function suggest(input: string, index: SuggestIndex, limit = 5): Suggestion[] {
  const q = normalize(input);
  const qf = compact(q);
  if (qf.length < 3) return [];
  const tol = tolerance(qf.length);
  const wantsTeam = /&|\band\b/i.test(input);
  const best = new Map<string, { score: number; e: Entry }>();
  for (const e of index.entries) {
    let score: number;
    if (e.norm.startsWith(q) || e.flat.startsWith(qf)) score = 0;
    else if (e.starts.some((s) => s > 0 && e.flat.startsWith(qf, s))) score = 1;
    else {
      if (!tol) continue;
      let d = tol + 1;
      for (const s of e.starts) {
        for (const len of [qf.length - 1, qf.length, qf.length + 1]) {
          if (s + len > e.flat.length || len < 3) continue;
          d = Math.min(d, editDistance(qf, e.flat.slice(s, s + len), tol));
          if (d === 1) break;
        }
      }
      if (d > tol) continue;
      score = 1 + d;
    }
    if (e.team && !wantsTeam) score += 0.5;
    const prev = best.get(e.key);
    // Prefer the canonical spelling when it ranks as well as an alias.
    if (!prev || score < prev.score || (score === prev.score && e.display === e.canonical && prev.e.display !== prev.e.canonical)) best.set(e.key, { score, e });
  }
  return [...best.values()]
    .sort((a, b) => a.score - b.score || a.e.display.length - b.e.display.length || a.e.display.localeCompare(b.e.display))
    .slice(0, limit)
    .map(({ e }) => ({ entityKey: e.key, value: e.display, canonical: e.canonical }));
}
