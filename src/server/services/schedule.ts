/**
 * Daily show scheduling and practice selection.
 * Curation rules (CONTENT_GUIDE.md §6): easy opener, rising difficulty, no repeated
 * category, at most two championship questions, at most one women's-division question
 * (and none if one ran in the previous two daily shows), at most one question from a series
 * (see seriesOf), no shared primary source,
 * no question reused across daily shows, seasonal preferences.
 */
import type { Db } from '../db/client';
import { QUESTIONS_PER_SHOW } from '../../game/config';
import { specialForDate, specialByKey } from '../../game/specials';
import { addDays, dateForShowNumber, FIRST_SHOW_NUMBER, showNumberForDate, todayKey } from '../../game/time';
import { snapshotQuestion, dateStr } from './content';
import { loadHeldQuestions, loadLineup } from '../../content/load';

interface Candidate {
  id: string;
  category: string;
  difficulty: number;
  themes: string[];
  source: string;
}

export interface ShowRow {
  id: number;
  kind: 'daily' | 'practice';
  number: number | null;
  show_date: string | null;
  title: string | null;
  special: string | null;
  theme: string | null;
  status: 'scheduled' | 'published';
}

/** Deterministic PRNG so a date always produces the same draft. */
export function seededRandom(seed: string): () => number {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return () => {
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
}

/** Target difficulty per slot (1 = nearly everyone can name one, 5 = hardcore fans only). */
const SLOT_TARGET = [1, 1.5, 2, 2.5, 3, 3.5, 4];

/**
 * Question series that read alike ("Name a wrestler X faced at WrestleMania"): at most one per show,
 * whatever their categories. A series is marked by the end of the question id.
 */
const SERIES = [/-wrestlemania-opponents(-\d{4}-\d{4})?$/];
export function seriesOf(id: string): string | null {
  const m = SERIES.find((re) => re.test(id));
  return m ? m.source : null;
}

/** A women's-division question: kept to one a show, and not on consecutive days. */
export function isWomens(c: { category: string; themes?: readonly string[] }): boolean {
  return c.category === 'womens' || (c.themes ?? []).includes('womens');
}

export function curate(cands: Candidate[], seed: string, prefer: string[] = [], count = QUESTIONS_PER_SHOW): Candidate[] {
  const rnd = seededRandom(seed);
  const pool = cands.map((c) => ({ c, jitter: rnd() }));
  const chosen: Candidate[] = [];
  for (let slot = 0; slot < count; slot++) {
    let best: { c: Candidate; s: number } | null = null;
    for (const { c, jitter } of pool) {
      if (chosen.includes(c)) continue;
      if (chosen.some((x) => x.category === c.category)) continue;
      if (c.source && chosen.some((x) => x.source === c.source)) continue;
      if (c.category === 'championships' && chosen.filter((x) => x.category === 'championships').length >= 2) continue;
      if (isWomens(c) && chosen.some(isWomens)) continue;
      if (seriesOf(c.id) && chosen.some((x) => seriesOf(x.id) === seriesOf(c.id))) continue;
      let s = -Math.abs(c.difficulty - SLOT_TARGET[slot]) * 2 + jitter * 1.5;
      if (prefer.length && slot >= 2 && slot <= 5 && prefer.includes(c.category) && !chosen.some((x) => prefer.includes(x.category))) s += 4;
      if (!best || s > best.s) best = { c, s };
    }
    if (!best) {
      // Relax category/source constraints rather than fail.
      const rest = pool.map((p) => p.c).filter((c) => !chosen.includes(c));
      if (!rest.length) break;
      rest.sort((a, b) => Math.abs(a.difficulty - SLOT_TARGET[slot]) - Math.abs(b.difficulty - SLOT_TARGET[slot]));
      chosen.push(rest[0]);
    } else chosen.push(best.c);
  }
  // Enforce the difficulty ramp: stable sort by difficulty.
  return chosen.map((c, i) => ({ c, i })).sort((a, b) => a.c.difficulty - b.c.difficulty || a.i - b.i).map((x) => x.c);
}

async function candidates(db: Db, pool: 'daily' | 'practice' | 'any', extraWhere = '', params: unknown[] = []): Promise<Candidate[]> {
  const poolClause = pool === 'any' ? '' : `and q.pool = '${pool}'`;
  const rows = (
    await db.query<{ id: string; category: string; difficulty: number; themes: string[]; sources: { url: string }[] }>(
      `select q.id, q.category, q.difficulty, q.themes, q.sources from questions q
       where q.status = 'verified' ${poolClause} ${extraWhere}`,
      params,
    )
  ).rows;
  return rows.map((r) => ({ id: r.id, category: r.category, difficulty: r.difficulty, themes: r.themes, source: r.sources?.[0]?.url ?? '' }));
}

/** Whether either of the two daily shows before dateKey ran a women's-division question. */
async function womensRecently(db: Db, dateKey: string): Promise<boolean> {
  const r = await db.query<{ category: string; themes: string[] }>(
    `select q.category, q.themes from shows s join show_questions sq on sq.show_id = s.id join questions q on q.id = sq.question_id
     where s.kind = 'daily' and s.show_date >= $1::date and s.show_date < $2::date`,
    [addDays(dateKey, -2), dateKey],
  );
  return r.rows.some(isWomens);
}

export async function getShowByDate(db: Db, dateKey: string): Promise<ShowRow | null> {
  const r = await db.query<ShowRow>(`select * from shows where kind = 'daily' and show_date = $1`, [dateKey]);
  const s = r.rows[0];
  if (s) s.show_date = dateStr(s.show_date);
  return s ?? null;
}

export async function getShowByNumber(db: Db, n: number): Promise<ShowRow | null> {
  const r = await db.query<ShowRow>(`select * from shows where kind = 'daily' and number = $1`, [n]);
  const s = r.rows[0];
  if (s) s.show_date = dateStr(s.show_date);
  return s ?? null;
}

export async function getShow(db: Db, id: number): Promise<ShowRow | null> {
  const s = (await db.query<ShowRow>(`select * from shows where id = $1`, [id])).rows[0];
  if (s) s.show_date = dateStr(s.show_date);
  return s ?? null;
}

/** Create a daily show from explicit question ids (admin) or by curation. */
export async function createDailyShow(
  db: Db,
  dateKey: string,
  opts: { questionIds?: string[]; title?: string | null; special?: string | null; createdBy?: string } = {},
): Promise<ShowRow> {
  return db.tx(async (t) => {
    const existing = await getShowByDate(t, dateKey);
    if (existing) return existing;
    const special = opts.special !== undefined ? specialByKey(opts.special) : specialForDate(dateKey);
    let ids = opts.questionIds;
    if (!ids) {
      // The planned lineup wins when every question in it is verified and unused.
      const planned = loadLineup()[dateKey];
      if (planned?.length === QUESTIONS_PER_SHOW) {
        // A retired question still runs on a date that is already due, so a rebuilt database
        // (or a day that started before the question was retired) matches what players saw.
        const ok = await t.query<{ id: string }>(
          `select q.id from questions q where q.id = any($1::text[])
           and (q.status = 'verified' or (q.status = 'retired' and $2::date <= $3::date))
           and not exists (select 1 from daily_question_usage u where u.question_id = q.id)`,
          [planned, dateKey, todayKey()],
        );
        if (ok.rows.length === planned.length) ids = planned;
      }
    }
    if (!ids) {
      let cands = await candidates(t, 'daily', `and not exists (select 1 from daily_question_usage u where u.question_id = q.id)`);
      // Women's-division questions skip a day after one has run in either of the two previous shows.
      if (await womensRecently(t, dateKey)) {
        const rest = cands.filter((c) => !isWomens(c));
        if (curate(rest, `daily:${dateKey}`).length === QUESTIONS_PER_SHOW) cands = rest;
      }
      // Questions seen in testing wait until the rest have aired.
      const held = loadHeldQuestions();
      const fresh = curate(cands.filter((c) => !held.has(c.id)), `daily:${dateKey}`, special?.prefer ?? []);
      ids = (fresh.length === QUESTIONS_PER_SHOW ? fresh : curate(cands, `daily:${dateKey}`, special?.prefer ?? [])).map((c) => c.id);
    }
    if (ids.length !== QUESTIONS_PER_SHOW) throw new Error(`not enough unused verified questions to build a show for ${dateKey} (${ids.length}/${QUESTIONS_PER_SHOW})`);
    const used = await t.query<{ question_id: string }>(`select question_id from daily_question_usage where question_id = any($1::text[])`, [ids]);
    if (used.rows.length) throw new Error(`questions already used in another daily show: ${used.rows.map((r) => r.question_id).join(', ')}`);
    const number = showNumberForDate(dateKey);
    const show = (
      await t.query<ShowRow>(
        `insert into shows (kind, number, show_date, title, special, status, created_by) values ('daily', $1, $2, $3, $4, $5, $6) returning *`,
        [number, dateKey, opts.title ?? special?.title ?? null, special?.key ?? null, dateKey <= todayKey() ? 'published' : 'scheduled', opts.createdBy ?? 'auto'],
      )
    ).rows[0];
    for (let i = 0; i < ids.length; i++) {
      const snap = await snapshotQuestion(t, ids[i]);
      await t.query(`insert into show_questions (show_id, position, question_id, snapshot) values ($1,$2,$3,$4)`, [show.id, i, ids[i], JSON.stringify(snap)]);
      await t.query(`insert into daily_question_usage (question_id, show_id) values ($1,$2)`, [ids[i], show.id]);
    }
    show.show_date = dateStr(show.show_date);
    return show;
  });
}

/** Make sure today's show exists (auto-curates if an editor hasn't scheduled one) and is published. */
export async function ensureDailyShow(db: Db, dateKey = todayKey()): Promise<ShowRow | null> {
  let show = await getShowByDate(db, dateKey);
  if (!show) {
    try {
      show = await createDailyShow(db, dateKey);
    } catch (e) {
      // A concurrent request may have created it; otherwise there's no content.
      show = await getShowByDate(db, dateKey);
      if (!show) {
        console.error('[schedule] could not create show', dateKey, (e as Error).message);
        return null;
      }
    }
  }
  if (show.status !== 'published' && dateKey <= todayKey()) {
    await db.query(`update shows set status = 'published' where id = $1`, [show.id]);
    show.status = 'published';
  }
  return show;
}

/** Schedule every missing daily show from `from` for `days` days. */
export async function fillSchedule(db: Db, from: string, days: number, createdBy = 'auto'): Promise<{ created: string[]; failed: string | null }> {
  const created: string[] = [];
  for (let i = 0; i < days; i++) {
    const d = addDays(from, i);
    if (showNumberForDate(d) < FIRST_SHOW_NUMBER) continue;
    if (await getShowByDate(db, d)) continue;
    try {
      await createDailyShow(db, d, { createdBy });
      created.push(d);
    } catch (e) {
      return { created, failed: `${d}: ${(e as Error).message}` };
    }
  }
  return { created, failed: null };
}

export async function showQuestionIds(db: Db, showId: number): Promise<string[]> {
  return (await db.query<{ question_id: string }>(`select question_id from show_questions where show_id = $1 order by position`, [showId])).rows.map((r) => r.question_id);
}

/**
 * Questions eligible for Dark Matches: practice-pool questions plus daily
 * questions whose show has already aired. Unaired daily questions never leak.
 */
export async function practiceCandidates(db: Db, theme?: string | null): Promise<Candidate[]> {
  const today = todayKey();
  const where = `and (q.pool = 'practice' or exists (
      select 1 from daily_question_usage u join shows s on s.id = u.show_id where u.question_id = q.id and s.show_date < $1))
    ${theme ? 'and $2 = any(q.themes)' : ''}`;
  // Never a question planned for today or a later daily show.
  const ahead = new Set(Object.entries(loadLineup()).filter(([d]) => d >= today).flatMap(([, ids]) => ids));
  return (await candidates(db, 'any', where, theme ? [today, theme] : [today])).filter((c) => !ahead.has(c.id));
}

export async function createPracticeShow(db: Db, playerId: string, theme?: string | null): Promise<ShowRow> {
  const cands = await practiceCandidates(db, theme);
  // Avoid questions this player saw in their recent practice runs.
  const recent = new Set(
    (
      await db.query<{ question_id: string }>(
        `select sq.question_id from plays p join show_questions sq on sq.show_id = p.show_id
         where p.player_id = $1 and p.mode in ('practice', 'archive') order by p.started_at desc limit 140`,
        [playerId],
      )
    ).rows.map((r) => r.question_id),
  );
  const fresh = cands.filter((c) => !recent.has(c.id));
  const pool = fresh.length >= QUESTIONS_PER_SHOW ? fresh : cands;
  const picked = curate(pool, `practice:${playerId}:${Date.now()}:${Math.random()}`, [], Math.min(QUESTIONS_PER_SHOW, pool.length));
  if (picked.length < 3) throw new Error('not-enough-questions');
  return db.tx(async (t) => {
    const show = (await t.query<ShowRow>(`insert into shows (kind, theme, status, created_by) values ('practice', $1, 'published', 'practice') returning *`, [theme ?? null])).rows[0];
    for (let i = 0; i < picked.length; i++) {
      const snap = await snapshotQuestion(t, picked[i].id);
      await t.query(`insert into show_questions (show_id, position, question_id, snapshot) values ($1,$2,$3,$4)`, [show.id, i, picked[i].id, JSON.stringify(snap)]);
    }
    return show;
  });
}

export function todayShowNumber(): number {
  return showNumberForDate(todayKey());
}

export { dateForShowNumber };
