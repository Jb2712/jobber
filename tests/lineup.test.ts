import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '../src/server/db/client';
import { freshDb } from './helpers';
import { addDays, todayKey } from '../src/game/time';

const plan = vi.hoisted(() => ({ lineup: {} as Record<string, string[]> }));
vi.mock('../src/content/load', async (orig) => ({ ...(await orig<typeof import('../src/content/load')>()), loadLineup: () => plan.lineup }));
const { createDailyShow, practiceCandidates } = await import('../src/server/services/schedule');

let db: Db;
let ids: string[];
beforeEach(async () => {
  db = await freshDb();
  ids = (await db.query<{ id: string }>(`select id from questions where status = 'verified' and pool = 'daily' order by id limit 7`)).rows.map((r) => r.id);
});
const questionsOf = async (showId: string | number) =>
  (await db.query<{ question_id: string }>(`select question_id from show_questions where show_id = $1 order by position`, [showId])).rows.map((r) => r.question_id);

describe('planned lineup', () => {
  it('builds a planned date from the lineup, in order', async () => {
    const date = addDays(todayKey(), 3);
    plan.lineup = { [date]: [...ids].reverse() };
    expect(await questionsOf((await createDailyShow(db, date)).id)).toEqual([...ids].reverse());
  });

  it('falls back to curating when a planned question was already used', async () => {
    const a = addDays(todayKey(), 3), b = addDays(todayKey(), 4);
    plan.lineup = { [a]: ids, [b]: ids };
    await createDailyShow(db, a);
    const second = await questionsOf((await createDailyShow(db, b)).id);
    expect(second).toHaveLength(7);
    expect(second.some((id) => ids.includes(id))).toBe(false);
  });

  it('keeps questions planned for today or later out of Dark Matches', async () => {
    await db.query(`update questions set pool = 'practice' where id = any($1::text[])`, [ids]);
    plan.lineup = { [todayKey()]: ids.slice(0, 3), [addDays(todayKey(), 5)]: ids.slice(3), [addDays(todayKey(), -5)]: [] };
    const cands = (await practiceCandidates(db)).map((c) => c.id);
    expect(cands.length).toBeGreaterThan(0);
    expect(cands.some((id) => ids.includes(id))).toBe(false);
  });
});

describe('women\'s-division spacing', () => {
  const cand = (i: number, category: string, themes: string[] = [], difficulty = (i % 5) + 1) => ({ id: `c${i}`, category, difficulty, themes, source: `s${i}` });

  it('never deals two women\'s-division questions in one show', async () => {
    const { curate } = await import('../src/server/services/schedule');
    const cats = ['championships', 'wrestlemania', 'royal-rumble', 'history', 'factions', 'video-games', 'nxt', 'events'];
    const cands = [
      ...cats.map((c, i) => cand(i, c)),
      cand(20, 'womens'),
      cand(21, 'stipulations', ['womens']),
      cand(22, 'managers', ['womens']),
    ];
    for (let n = 0; n < 25; n++) {
      const show = curate(cands, `seed-${n}`);
      expect(show).toHaveLength(7);
      expect(show.filter((c) => c.category === 'womens' || c.themes.includes('womens')).length).toBeLessThanOrEqual(1);
    }
  });

  it('deals at most one question from a series, such as WrestleMania opponents', async () => {
    const { curate, seriesOf } = await import('../src/server/services/schedule');
    expect(seriesOf('the-rock-wrestlemania-opponents')).not.toBeNull();
    expect(seriesOf('shawn-michaels-wrestlemania-opponents-2005-2010')).toBe(seriesOf('edge-wrestlemania-opponents'));
    expect(seriesOf('wrestlemania-main-eventers-1980s')).toBeNull();
    const cats = ['championships', 'wrestlemania', 'royal-rumble', 'history', 'factions', 'video-games', 'nxt', 'events', 'pg-era', 'modern-wwe'];
    const cands = cats.map((c, i) => ({ ...cand(i, c), id: i < 4 ? `w${i}-wrestlemania-opponents` : `c${i}` }));
    for (let n = 0; n < 25; n++) {
      const show = curate(cands, `series-${n}`);
      expect(show).toHaveLength(7);
      expect(show.filter((c) => seriesOf(c.id)).length).toBe(1);
    }
  });

  it('skips women\'s-division questions when one ran in the previous two shows', async () => {
    plan.lineup = {};
    const all = (await db.query<{ id: string; category: string }>(`select id, category from questions where status = 'verified' and pool = 'daily' order by id`)).rows;
    const womens = all.filter((r) => r.category === 'womens').map((r) => r.id);
    // Make several more questions women's-division by theme.
    const themed = all.filter((r) => r.category !== 'womens').slice(0, 4).map((r) => r.id);
    await db.query(`update questions set themes = array['womens'] where id = any($1::text[])`, [themed]);
    const day1 = addDays(todayKey(), 2);
    const first = [womens[0] ?? themed[0], ...all.map((r) => r.id).filter((id) => !womens.includes(id) && !themed.includes(id)).slice(0, 6)];
    await createDailyShow(db, day1, { questionIds: first });
    const next = await questionsOf((await createDailyShow(db, addDays(day1, 1))).id);
    expect(next).toHaveLength(7);
    expect(next.some((id) => womens.includes(id) || themed.includes(id))).toBe(false);
  });
});

describe('retired questions', () => {
  it('are never dealt again, but a show already due keeps its planned questions', async () => {
    await db.query(`update questions set status = 'retired' where id = $1`, [ids[0]]);
    const later = addDays(todayKey(), 6);
    plan.lineup = { [todayKey()]: ids, [later]: ids };
    expect(await questionsOf((await createDailyShow(db, todayKey())).id)).toEqual(ids);
    await db.query(`delete from daily_question_usage`);
    const future = await questionsOf((await createDailyShow(db, later)).id);
    expect(future).toHaveLength(7);
    expect(future).not.toContain(ids[0]);
    expect((await practiceCandidates(db)).map((c) => c.id)).not.toContain(ids[0]);
  });
});
