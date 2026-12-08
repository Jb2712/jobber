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
