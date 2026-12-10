import type { Db } from '../db/client';
import type { ContentQuestion } from '../../content/schema';
import { buildCatalog, entityKeyOf, answerNameSets } from '../../content/catalog';
import { resolveTiers, type Popularity } from '../../content/rarity';
import { buildMatchIndex, type MatchIndex, type NameSet } from '../../game/matcher';
import { buildDidYouMeanIndex, type DidYouMeanIndex } from '../../game/didyoumean';
import type { CategoryKey, TierKey } from '../../game/config';

export interface SnapshotAnswer {
  /** entity key */
  k: string;
  /** display name */
  n: string;
  /** accepted names (aliases) */
  a: string[];
  /** tier */
  t: Exclude<TierKey, 'botch'>;
}

export interface QuestionSnapshot {
  id: string;
  text: string;
  scope: string;
  explanation: string;
  category: CategoryKey;
  themes: string[];
  difficulty: number;
  cutoff: string | null;
  sources: { url: string; title: string }[];
  answers: SnapshotAnswer[];
}

export interface QuestionRow {
  id: string;
  text: string;
  scope: string;
  explanation: string;
  category: CategoryKey;
  themes: string[];
  difficulty: number;
  cutoff: string | null;
  status: 'verified' | 'draft' | 'retired';
  pool: 'daily' | 'practice';
  sources: { url: string; title: string; accessed?: string }[];
  verification: Record<string, string>;
}

export interface AnswerRow {
  id: number;
  question_id: string;
  entity_key: string;
  name: string;
  aliases: string[];
  wiki: string | null;
  est: string | null;
  tier: Exclude<TierKey, 'botch'>;
  tier_source: string;
  strict: boolean;
  note: string | null;
}

export function dateStr(v: unknown): string | null {
  if (!v) return null;
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  return String(v).slice(0, 10);
}

/**
 * Upsert question-bank content from JSON. Never touches show snapshots, so
 * re-importing can't change the scoring of a published show.
 */
export async function importQuestions(
  db: Db,
  questions: ContentQuestion[],
  popularity: Popularity,
  opts: { poolFor?: (q: ContentQuestion) => 'daily' | 'practice' } = {},
): Promise<{ upserted: number; answers: number }> {
  let answers = 0;
  await db.tx(async (t) => {
    for (const q of questions) {
      const tiers = resolveTiers(q, popularity);
      const existing = await t.query<{ pool: string }>('select pool from questions where id = $1', [q.id]);
      const pool = existing.rows[0]?.pool ?? opts.poolFor?.(q) ?? 'daily';
      await t.query(
        `insert into questions (id, text, scope, explanation, category, themes, difficulty, cutoff, status, pool, sources, verification, updated_at)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12, now())
         on conflict (id) do update set text = excluded.text, scope = excluded.scope, explanation = excluded.explanation,
           category = excluded.category, themes = excluded.themes, difficulty = excluded.difficulty, cutoff = excluded.cutoff,
           status = case when questions.status = 'retired' then 'retired' else excluded.status end,
           sources = excluded.sources, verification = excluded.verification, updated_at = now()`,
        [q.id, q.text, q.scope, q.explanation, q.category, q.themes, q.difficulty, q.cutoff, q.status, pool, JSON.stringify(q.sources), JSON.stringify(q.verification)],
      );
      const keys: string[] = [];
      for (let i = 0; i < q.answers.length; i++) {
        const a = q.answers[i];
        const key = entityKeyOf(a);
        keys.push(key);
        await t.query(
          `insert into answers (question_id, entity_key, name, aliases, wiki, est, tier, tier_source, strict, note)
           values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
           on conflict (question_id, entity_key) do update set name = excluded.name, aliases = excluded.aliases, wiki = excluded.wiki,
             est = excluded.est, tier = case when answers.tier_source = 'admin' then answers.tier else excluded.tier end,
             tier_source = case when answers.tier_source = 'admin' then 'admin' else excluded.tier_source end,
             strict = excluded.strict, note = excluded.note`,
          [q.id, key, a.name, a.aliases ?? [], a.wiki ?? null, a.est, tiers[i].tier, tiers[i].source, !!a.strict, a.note ?? null],
        );
        answers++;
      }
      // Answers removed from the JSON are removed from the bank (snapshots keep their own copy).
      await t.query(`delete from answers where question_id = $1 and not (entity_key = any($2::text[])) and tier_source <> 'admin'`, [q.id, keys]);
    }
    await bumpContentVersion(t);
  });
  return { upserted: questions.length, answers };
}

export async function importDistractors(db: Db, items: NameSet[]) {
  for (const d of items) {
    await db.query(
      `insert into distractors (entity_key, name, aliases) values ($1,$2,$3)
       on conflict (entity_key) do update set name = excluded.name, aliases = excluded.aliases`,
      [d.entityKey, d.canonical, d.names],
    );
  }
}

export async function bumpContentVersion(db: Db) {
  await db.query(`update settings set value = to_jsonb(coalesce((value)::text::int, 0) + 1) where key = 'content_version'`);
  catalogCache = null;
}

export async function loadQuestion(db: Db, id: string): Promise<{ q: QuestionRow; answers: AnswerRow[] } | null> {
  const q = (await db.query<QuestionRow>('select * from questions where id = $1', [id])).rows[0];
  if (!q) return null;
  q.cutoff = dateStr(q.cutoff);
  const answers = (await db.query<AnswerRow>('select * from answers where question_id = $1 order by name', [id])).rows;
  return { q, answers };
}

// ---------------------------------------------------------------- catalogue

interface CatalogCache {
  version: number;
  checkedAt: number;
  distractors: NameSet[];
  /** entity key -> all names known catalogue-wide (non-strict aliases) */
  names: Map<string, Set<string>>;
  indexes: Map<string, MatchIndex>;
  /** Every name in the game, for "Did you mean …?" (built on first use). */
  dym?: DidYouMeanIndex;
}
let catalogCache: CatalogCache | null = null;

async function contentVersion(db: Db): Promise<number> {
  const r = await db.query<{ value: unknown }>(`select value from settings where key = 'content_version'`);
  return Number(r.rows[0]?.value ?? 1);
}

export async function getCatalog(db: Db): Promise<CatalogCache> {
  const now = Date.now();
  if (catalogCache && now - catalogCache.checkedAt < 30_000) return catalogCache;
  const version = await contentVersion(db);
  if (catalogCache && catalogCache.version === version) {
    catalogCache.checkedAt = now;
    return catalogCache;
  }
  const rows = (await db.query<{ entity_key: string; name: string; aliases: string[]; strict: boolean }>('select entity_key, name, aliases, strict from answers')).rows;
  const dis = (await db.query<{ entity_key: string; name: string; aliases: string[] }>('select entity_key, name, aliases from distractors')).rows;
  const names = new Map<string, Set<string>>();
  const canonical = new Map<string, string>();
  for (const r of rows) {
    let s = names.get(r.entity_key);
    if (!s) names.set(r.entity_key, (s = new Set()));
    s.add(r.name);
    if (!r.strict) for (const a of r.aliases) s.add(a);
    if (!canonical.has(r.entity_key)) canonical.set(r.entity_key, r.name);
  }
  for (const d of dis) {
    let s = names.get(d.entity_key);
    if (!s) names.set(d.entity_key, (s = new Set()));
    s.add(d.name);
    for (const a of d.aliases) s.add(a);
    if (!canonical.has(d.entity_key)) canonical.set(d.entity_key, d.name);
  }
  const distractors: NameSet[] = [...names].map(([k, s]) => ({ entityKey: k, canonical: canonical.get(k) ?? k, names: [...s] }));
  catalogCache = { version, checkedAt: now, distractors, names, indexes: new Map() };
  return catalogCache;
}

/** "Did you mean …?" index over every name in the game; it never depends on the current question. */
export async function didYouMeanIndex(db: Db): Promise<DidYouMeanIndex> {
  const cat = await getCatalog(db);
  return (cat.dym ??= buildDidYouMeanIndex(cat.distractors));
}

/** Match index for a snapshot (cached by a caller-provided key, e.g. "show:12:3"). */
export async function matchIndexFor(db: Db, cacheKey: string, snap: QuestionSnapshot): Promise<MatchIndex> {
  const cat = await getCatalog(db);
  const hit = cat.indexes.get(cacheKey);
  if (hit) return hit;
  const answers: NameSet[] = snap.answers.map((a) => ({ entityKey: a.k, canonical: a.n, names: a.a }));
  const idx = buildMatchIndex(answers, cat.distractors);
  if (cat.indexes.size > 500) cat.indexes.clear();
  cat.indexes.set(cacheKey, idx);
  return idx;
}

/** Build an immutable snapshot of a question (answers, accepted names, tiers) for a show. */
export async function snapshotQuestion(db: Db, questionId: string): Promise<QuestionSnapshot> {
  const loaded = await loadQuestion(db, questionId);
  if (!loaded) throw new Error(`question ${questionId} not found`);
  const { q, answers } = loaded;
  const cat = await getCatalog(db);
  return {
    id: q.id,
    text: q.text,
    scope: q.scope,
    explanation: q.explanation,
    category: q.category,
    themes: q.themes,
    difficulty: q.difficulty,
    cutoff: q.cutoff,
    sources: (q.sources || []).map((s) => ({ url: s.url, title: s.title })),
    answers: answers.map((a) => {
      const names = new Set<string>(a.aliases);
      if (!a.strict) for (const n of cat.names.get(a.entity_key) ?? []) names.add(n);
      names.delete(a.name);
      return { k: a.entity_key, n: a.name, a: [...names], t: a.tier };
    }),
  };
}

export { buildCatalog, answerNameSets };
