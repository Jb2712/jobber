/**
 * Context-aware answer matching.
 *
 * Every typed answer is resolved against a *global* catalogue of known names
 * (answers to this question plus every other entity we know about) before it
 * is accepted. That way "Matt Hardy" resolves to Matt Hardy and is rejected
 * for a Jeff-Hardy-only question, instead of being fuzzily "corrected" to Jeff.
 *
 * Rules:
 *  1. Exact (normalised or spaceless) hit on an answer name  -> correct.
 *  2. Exact hit on a known non-answer entity                  -> incorrect.
 *  3. Fuzzy (Damerau-Levenshtein) only for inputs of 5+ chars,
 *     with tolerance scaled by length, and only when the best answer is
 *     strictly closer than every known non-answer name and unambiguous.
 */
import { compact, normalize } from './normalize';

export interface IndexEntry {
  norm: string;
  compact: string;
  entityKey: string;
  isAnswer: boolean;
  /** Short or ambiguous aliases are exact-only (never fuzzy matched). */
  exactOnly: boolean;
}

export interface MatchIndex {
  exact: Map<string, Set<string>>;
  compactExact: Map<string, Set<string>>;
  entries: IndexEntry[];
  answerKeys: Set<string>;
  canonicalNorm: Map<string, string>;
}

export interface NameSet {
  entityKey: string;
  canonical: string;
  names: string[];
}

export type MatchResult =
  | { kind: 'correct'; entityKey: string; fuzzy: boolean; distance: number }
  | { kind: 'incorrect'; reason: 'empty' | 'unknown' | 'not-on-list' | 'ambiguous'; entityKey?: string };

function add(map: Map<string, Set<string>>, k: string, v: string) {
  if (!k) return;
  let s = map.get(k);
  if (!s) map.set(k, (s = new Set()));
  s.add(v);
}

export function buildMatchIndex(answers: NameSet[], distractors: NameSet[]): MatchIndex {
  const exact = new Map<string, Set<string>>();
  const compactExact = new Map<string, Set<string>>();
  const entries: IndexEntry[] = [];
  const answerKeys = new Set(answers.map((a) => a.entityKey));
  const canonicalNorm = new Map<string, string>();
  const seen = new Set<string>();
  const push = (ns: NameSet, isAnswer: boolean) => {
    canonicalNorm.set(ns.entityKey, normalize(ns.canonical));
    for (const raw of [ns.canonical, ...ns.names]) {
      const n = normalize(raw);
      if (!n) continue;
      const dedupe = `${ns.entityKey}|${n}`;
      if (seen.has(dedupe)) continue;
      seen.add(dedupe);
      const c = compact(n);
      add(exact, n, ns.entityKey);
      add(compactExact, c, ns.entityKey);
      entries.push({ norm: n, compact: c, entityKey: ns.entityKey, isAnswer, exactOnly: c.length <= 4 });
    }
  };
  for (const a of answers) push(a, true);
  for (const d of distractors) if (!answerKeys.has(d.entityKey)) push(d, false);
  return { exact, compactExact, entries, answerKeys, canonicalNorm };
}

/** Maximum edit distance tolerated for an input of the given (spaceless) length. */
export function fuzzTolerance(len: number): number {
  if (len <= 4) return 0;
  if (len <= 7) return 1;
  if (len <= 12) return 2;
  return 3;
}

/** Optimal-string-alignment Damerau-Levenshtein with early exit above `max`. */
export function editDistance(a: string, b: string, max = Infinity): number {
  if (a === b) return 0;
  const la = a.length, lb = b.length;
  if (Math.abs(la - lb) > max) return max + 1;
  if (!la) return lb;
  if (!lb) return la;
  let prev2 = new Array<number>(lb + 1).fill(0);
  let prev = Array.from({ length: lb + 1 }, (_, j) => j);
  let cur = new Array<number>(lb + 1).fill(0);
  for (let i = 1; i <= la; i++) {
    cur[0] = i;
    let rowMin = cur[0];
    for (let j = 1; j <= lb; j++) {
      const cost = a.charCodeAt(i - 1) === b.charCodeAt(j - 1) ? 0 : 1;
      let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      if (i > 1 && j > 1 && a.charCodeAt(i - 1) === b.charCodeAt(j - 2) && a.charCodeAt(i - 2) === b.charCodeAt(j - 1)) {
        v = Math.min(v, prev2[j - 2] + 1);
      }
      cur[j] = v;
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > max) return max + 1;
    [prev2, prev, cur] = [prev, cur, prev2];
  }
  return prev[lb];
}

function pickAnswer(keys: Set<string>, index: MatchIndex, n: string): MatchResult | null {
  const answerHits = [...keys].filter((k) => index.answerKeys.has(k));
  if (answerHits.length === 1) return { kind: 'correct', entityKey: answerHits[0], fuzzy: false, distance: 0 };
  if (answerHits.length > 1) {
    // Prefer the entity whose canonical name is exactly what was typed.
    const canon = answerHits.filter((k) => index.canonicalNorm.get(k) === n);
    if (canon.length === 1) return { kind: 'correct', entityKey: canon[0], fuzzy: false, distance: 0 };
    return { kind: 'incorrect', reason: 'ambiguous' };
  }
  if (keys.size > 0) return { kind: 'incorrect', reason: 'not-on-list', entityKey: [...keys][0] };
  return null;
}

export function matchAnswer(input: string, index: MatchIndex): MatchResult {
  const n = normalize(input);
  if (!n || n.length < 2) return { kind: 'incorrect', reason: 'empty' };
  const c = compact(n);

  const exactHit = index.exact.get(n);
  if (exactHit) {
    const r = pickAnswer(exactHit, index, n);
    if (r) return r;
  }
  const compactHit = index.compactExact.get(c);
  if (compactHit) {
    const r = pickAnswer(compactHit, index, n);
    if (r) return r;
  }

  const tol = fuzzTolerance(c.length);
  if (tol === 0) return { kind: 'incorrect', reason: 'unknown' };

  let bestAnswerD = Infinity;
  let bestOtherD = Infinity;
  const bestAnswerKeys = new Set<string>();
  for (const e of index.entries) {
    if (e.exactOnly) continue;
    const limit = Math.min(tol, Math.max(bestAnswerD, bestOtherD));
    const d = editDistance(c, e.compact, limit);
    if (d > tol) continue;
    // Never let a tiny entry swallow a long typo: tolerance also bounded by the entry's own length.
    if (d > fuzzTolerance(e.compact.length)) continue;
    if (e.isAnswer) {
      if (d < bestAnswerD) {
        bestAnswerD = d;
        bestAnswerKeys.clear();
      }
      if (d === bestAnswerD) bestAnswerKeys.add(e.entityKey);
    } else if (d < bestOtherD) {
      bestOtherD = d;
    }
  }
  if (bestAnswerD === Infinity) return { kind: 'incorrect', reason: 'unknown' };
  if (bestOtherD <= bestAnswerD) return { kind: 'incorrect', reason: 'ambiguous' };
  if (bestAnswerKeys.size !== 1) return { kind: 'incorrect', reason: 'ambiguous' };
  return { kind: 'correct', entityKey: [...bestAnswerKeys][0], fuzzy: true, distance: bestAnswerD };
}
