import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '../src/server/db/client';
import { freshDb, newPlayer } from './helpers';
import { ensureDailyShow, fillSchedule, getShowByDate, practiceCandidates, createDailyShow } from '../src/server/services/schedule';
import { startPlay, revealQuestion, submitAnswer, skipQuestion, getPlayState, getResults, fileDispute, PlayError } from '../src/server/services/plays';
import { addDays, todayKey, showNumberForDate } from '../src/game/time';
import { careerRecord } from '../src/server/services/stats';

let db: Db;
beforeEach(async () => {
  db = await freshDb();
});

async function rid() {
  return `req_${Math.random().toString(36).slice(2, 12)}`;
}

async function correctNameFor(playId: string, position: number) {
  // Look up the show's snapshot directly (test-only) to find a valid answer.
  const r = await db.query<{ snapshot: { answers: { n: string; t: string }[] } }>(
    `select sq.snapshot from show_questions sq join plays p on p.show_id = sq.show_id where p.id = $1 and sq.position = $2`,
    [playId, position],
  );
  return r.rows[0].snapshot.answers;
}

describe('daily show selection', () => {
  it('creates exactly one show per date with 7 unique questions and a rising difficulty', async () => {
    const today = todayKey();
    const a = await ensureDailyShow(db, today);
    const b = await ensureDailyShow(db, today);
    expect(a!.id).toBe(b!.id);
    expect(a!.number).toBe(showNumberForDate(today));
    const qs = (await db.query<{ question_id: string; snapshot: { difficulty: number; category: string } }>(`select question_id, snapshot from show_questions where show_id = $1 order by position`, [a!.id])).rows;
    expect(qs).toHaveLength(7);
    expect(new Set(qs.map((q) => q.question_id)).size).toBe(7);
    const diffs = qs.map((q) => q.snapshot.difficulty);
    expect([...diffs].sort((x, y) => x - y)).toEqual(diffs);
    expect(new Set(qs.map((q) => q.snapshot.category)).size).toBe(7);
  });

  it('never reuses a question across daily shows and never uses the practice pool', async () => {
    await fillSchedule(db, todayKey(), 3);
    const rows = (await db.query<{ question_id: string; pool: string }>(`select sq.question_id, q.pool from show_questions sq join shows s on s.id = sq.show_id join questions q on q.id = sq.question_id where s.kind = 'daily'`)).rows;
    expect(rows.length).toBe(21);
    expect(new Set(rows.map((r) => r.question_id)).size).toBe(21);
    expect(rows.every((r) => r.pool === 'daily')).toBe(true);
    await expect(fillSchedule(db, addDays(todayKey(), 3), 2)).resolves.toMatchObject({ failed: expect.any(String) });
  });

  it('is deterministic for a date (same draft on a fresh database)', async () => {
    const s1 = await ensureDailyShow(db, '2026-12-20');
    const ids1 = (await db.query<{ question_id: string }>(`select question_id from show_questions where show_id = $1 order by position`, [s1!.id])).rows.map((r) => r.question_id);
    const db2 = await freshDb();
    const s2 = await ensureDailyShow(db2, '2026-12-20');
    const ids2 = (await db2.query<{ question_id: string }>(`select question_id from show_questions where show_id = $1 order by position`, [s2!.id])).rows.map((r) => r.question_id);
    expect(ids1).toEqual(ids2);
  });
});

describe('play loop', () => {
  it('runs a full daily show server-side with retries, skip, timeout and completion', async () => {
    const p = await newPlayer(db);
    let s = await startPlay(db, p.id, { mode: 'daily' });
    expect(s.total).toBe(7);
    expect(s.current).toBeNull(); // nothing revealed yet
    // State never includes answers
    expect(JSON.stringify(s)).not.toMatch(/Wrestler \d+-\d/);

    s = await revealQuestion(db, s.playId, p.id, 0);
    expect(s.current?.text).toMatch(/fixture wrestler/);
    expect(new Date(s.current!.deadlineAt).getTime() - new Date(s.current!.clockStartsAt).getTime()).toBe(25_000);

    // wrong then right
    const wrong = await submitAnswer(db, s.playId, p.id, { position: 0, answer: 'Nobody At All', clientId: await rid() });
    expect(wrong.result).toBe('incorrect');
    const answers = await correctNameFor(s.playId, 0);
    const hof = answers.find((a) => a.t === 'hall-of-famer')!;
    const right = await submitAnswer(db, s.playId, p.id, { position: 0, answer: hof.n.toUpperCase(), clientId: await rid() });
    expect(right).toMatchObject({ result: 'correct', tier: 'hall-of-famer', points: 100 });
    expect(right.state.score).toBe(100);

    // cannot answer again once locked
    const again = await submitAnswer(db, s.playId, p.id, { position: 0, answer: hof.n, clientId: await rid() });
    expect(again.result).toBe('not-active');

    // Q2: skip
    s = await revealQuestion(db, s.playId, p.id, 1);
    s = await skipQuestion(db, s.playId, p.id, 1);
    expect(s.questions[1]).toMatchObject({ status: 'skipped', points: 0 });

    // Q3: timeout (simulate by moving the deadline into the past)
    s = await revealQuestion(db, s.playId, p.id, 2);
    await db.query(`update play_questions set deadline_at = now() - interval '10 seconds' where play_id = $1 and position = 2`, [s.playId]);
    const late = await submitAnswer(db, s.playId, p.id, { position: 2, answer: 'anything', clientId: await rid() });
    expect(late.result).toBe('late');
    expect(late.state.questions[2].status).toBe('timeout');

    // cannot reveal out of order
    await expect(revealQuestion(db, s.playId, p.id, 5)).rejects.toBeInstanceOf(PlayError);

    // Q4..Q7: jobber answers via alias
    for (let pos = 3; pos < 7; pos++) {
      s = await revealQuestion(db, s.playId, p.id, pos);
      const ans = await correctNameFor(s.playId, pos);
      const r = await submitAnswer(db, s.playId, p.id, { position: pos, answer: ans.find((a) => a.t === 'jobber')!.n, clientId: await rid() });
      expect(r.result).toBe('correct');
      s = r.state;
    }
    expect(s.status).toBe('complete');
    expect(s.score).toBe(100 + 4 * 10);

    const results = await getResults(db, s.playId, p.id);
    expect(results.questions).toHaveLength(7);
    expect(results.questions[0].answers.length).toBeGreaterThan(3);
    expect(results.questions[0].measured).toBe(false); // not enough genuine data
    expect(results.questions[0].answers[0]).not.toHaveProperty('share');

    const career = await careerRecord(db, p.id);
    expect(career.showsPlayed).toBe(1);
    expect(career.bestScore).toBe(140);
    expect(career.achievements.find((a) => a.key === 'first-match')?.unlockedAt).toBeTruthy();
  });

  it('is idempotent for retried submissions', async () => {
    const p = await newPlayer(db);
    let s = await startPlay(db, p.id, { mode: 'daily' });
    s = await revealQuestion(db, s.playId, p.id, 0);
    const ans = await correctNameFor(s.playId, 0);
    const id = await rid();
    const a = await submitAnswer(db, s.playId, p.id, { position: 0, answer: ans[0].n, clientId: id });
    const b = await submitAnswer(db, s.playId, p.id, { position: 0, answer: ans[0].n, clientId: id });
    expect(a.result).toBe('correct');
    expect(b.result).toBe('correct');
    expect(b.state.score).toBe(a.state.score);
    const n = (await db.query<{ n: string }>(`select count(*)::text as n from attempts where play_id = $1`, [s.playId])).rows[0].n;
    expect(n).toBe('1');
  });

  it('recovers after a refresh: same play, same deadline, no new attempts', async () => {
    const p = await newPlayer(db);
    let s = await startPlay(db, p.id, { mode: 'daily' });
    s = await revealQuestion(db, s.playId, p.id, 0);
    await submitAnswer(db, s.playId, p.id, { position: 0, answer: 'wrong guess', clientId: await rid() });
    const again = await startPlay(db, p.id, { mode: 'daily' }); // "refresh"
    expect(again.playId).toBe(s.playId);
    expect(again.current?.deadlineAt).toBe(s.current?.deadlineAt);
    expect(again.current?.attempts).toHaveLength(1);
    const revealAgain = await revealQuestion(db, s.playId, p.id, 0); // idempotent reveal
    expect(revealAgain.current?.deadlineAt).toBe(s.current?.deadlineAt);
  });

  it('allows only one daily play per player and keeps players isolated', async () => {
    const p = await newPlayer(db);
    const q = await newPlayer(db);
    const a = await startPlay(db, p.id, { mode: 'daily' });
    const b = await startPlay(db, p.id, { mode: 'daily' });
    expect(a.playId).toBe(b.playId);
    await expect(getPlayState(db, a.playId, q.id)).rejects.toMatchObject({ code: 'not-found' });
    await expect(submitAnswer(db, a.playId, q.id, { position: 0, answer: 'x', clientId: await rid() })).rejects.toMatchObject({ code: 'not-found' });
  });

  it('hides answers until the play is complete (spoiler prevention)', async () => {
    const p = await newPlayer(db);
    const s = await startPlay(db, p.id, { mode: 'daily' });
    await expect(getResults(db, s.playId, p.id)).rejects.toMatchObject({ code: 'not-complete' });
  });

  it('suggests what a misspelt name probably meant, the same way on every question', async () => {
    const p = await newPlayer(db);
    let s = await startPlay(db, p.id, { mode: 'daily' });
    s = await revealQuestion(db, s.playId, p.id, 0);
    // Question 14 is in the practice pool, so its names are never answers to a daily question.
    const typo = 'Wrestler 14-5 hall-of-famr';
    const first = await submitAnswer(db, s.playId, p.id, { position: 0, answer: typo, clientId: await rid() });
    expect(first.result).toBe('incorrect');
    expect(first.didYouMean).toEqual(['Wrestler 14-5 hall-of-famer']);
    s = await skipQuestion(db, s.playId, p.id, 0);
    s = await revealQuestion(db, s.playId, p.id, 1);
    const second = await submitAnswer(db, s.playId, p.id, { position: 1, answer: typo, clientId: await rid() });
    expect(second.didYouMean).toEqual(first.didYouMean);
    // A correctly spelt name that just isn't on the list gets no suggestion.
    const exact = await submitAnswer(db, s.playId, p.id, { position: 1, answer: 'Wrestler 14-5 hall-of-famer', clientId: await rid() });
    expect(exact.reason).toBe('not-on-list');
    expect(exact.didYouMean).toBeUndefined();
  });

  it('only lets players dispute answers they actually submitted', async () => {
    const p = await newPlayer(db);
    let s = await startPlay(db, p.id, { mode: 'daily' });
    s = await revealQuestion(db, s.playId, p.id, 0);
    await submitAnswer(db, s.playId, p.id, { position: 0, answer: 'Mystery Man', clientId: await rid() });
    await expect(fileDispute(db, s.playId, p.id, { position: 0, text: 'Someone Else' })).rejects.toBeInstanceOf(PlayError);
    await expect(fileDispute(db, s.playId, p.id, { position: 0, text: 'mystery man' })).resolves.toEqual({ ok: true });
  });
});

describe('archive and practice', () => {
  it('serves past shows from the Tape Library but never future ones', async () => {
    // Pin the launch date so the past show always has a positive number, whatever today is.
    const saved = process.env.NEXT_PUBLIC_LAUNCH_DATE;
    process.env.NEXT_PUBLIC_LAUNCH_DATE = addDays(todayKey(), -10);
    try {
      const past = addDays(todayKey(), -2);
      const future = addDays(todayKey(), 2);
      const sp = await createDailyShow(db, past);
      await createDailyShow(db, future);
      const p = await newPlayer(db);
      const s = await startPlay(db, p.id, { mode: 'archive', number: sp.number! });
      expect(s.mode).toBe('archive');
      await expect(startPlay(db, p.id, { mode: 'archive', number: showNumberForDate(future) })).rejects.toMatchObject({ code: 'not-found' });
    } finally {
      if (saved === undefined) delete process.env.NEXT_PUBLIC_LAUNCH_DATE;
      else process.env.NEXT_PUBLIC_LAUNCH_DATE = saved;
    }
  });

  it('numbers the first show #000 and serves it from the Tape Library once it has aired', async () => {
    const saved = process.env.NEXT_PUBLIC_LAUNCH_DATE;
    process.env.NEXT_PUBLIC_LAUNCH_DATE = todayKey(); // #000 yesterday, #001 today
    try {
      await fillSchedule(db, addDays(todayKey(), -3), 4);
      const nums = (await db.query<{ number: number }>(`select number from shows where kind = 'daily' order by number`)).rows.map((r) => r.number);
      expect(nums).toEqual([0, 1]);
      const p = await newPlayer(db);
      const s = await startPlay(db, p.id, { mode: 'archive', number: 0 });
      expect(s.show.number).toBe(0);
    } finally {
      if (saved === undefined) delete process.env.NEXT_PUBLIC_LAUNCH_DATE;
      else process.env.NEXT_PUBLIC_LAUNCH_DATE = saved;
    }
  });

  it('Dark Matches never draw unaired daily questions', async () => {
    await fillSchedule(db, todayKey(), 2); // today + tomorrow are unaired/live
    const live = new Set((await db.query<{ question_id: string }>(`select question_id from daily_question_usage`)).rows.map((r) => r.question_id));
    const cands = await practiceCandidates(db);
    expect(cands.length).toBeGreaterThan(0);
    expect(cands.some((c) => live.has(c.id))).toBe(false);
    const p = await newPlayer(db);
    const s = await startPlay(db, p.id, { mode: 'practice' });
    const used = (await db.query<{ question_id: string }>(`select question_id from show_questions sq join plays pl on pl.show_id = sq.show_id where pl.id = $1`, [s.playId])).rows;
    expect(used.some((u) => live.has(u.question_id))).toBe(false);
    const show = await getShowByDate(db, todayKey());
    expect(show).toBeTruthy();
  });
});
