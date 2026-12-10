import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '../src/server/db/client';
import { freshDb, newPlayer } from './helpers';
import { createDailyShow, ensureDailyShow } from '../src/server/services/schedule';
import { getPlayState, getResults, revealQuestion, skipQuestion, startPlay, submitAnswer } from '../src/server/services/plays';
import { acquisitionSource, getChallenge, newChallengeCode, parseChallengeCode, recordShare, sanitizeSource, CODE_PATTERN } from '../src/server/services/challenges';
import { challengeStats } from '../src/server/services/challengeStats';
import { dailyDates } from '../src/server/services/stats';
import { challengeText, headToHead, venueInSentence } from '../src/game/share';
import { addDays, todayKey } from '../src/game/time';

let db: Db;
beforeEach(async () => {
  db = await freshDb();
});

const rid = () => `req_${Math.random().toString(36).slice(2, 12)}`;

async function answerOf(playId: string, position: number, tier: string) {
  const r = await db.query<{ snapshot: { answers: { n: string; t: string }[] } }>(
    `select sq.snapshot from show_questions sq join plays p on p.show_id = sq.show_id where p.id = $1 and sq.position = $2`,
    [playId, position],
  );
  return r.rows[0].snapshot.answers.find((a) => a.t === tier)!.n;
}

/** Plays a started show to the end: `picks[i]` is the tier to answer question i with, or null to skip. */
async function playThrough(playerId: string, playId: string, picks: (string | null)[]) {
  const state = await getPlayState(db, playId, playerId);
  for (let i = 0; i < state.total; i++) {
    await revealQuestion(db, playId, playerId, i);
    const tier = picks[i] ?? null;
    if (tier) {
      const r = await submitAnswer(db, playId, playerId, { position: i, answer: await answerOf(playId, i, tier), clientId: rid() });
      expect(r.result).toBe('correct');
    } else await skipQuestion(db, playId, playerId, i);
  }
  return getResults(db, playId, playerId);
}

const events = async (kind: string) =>
  (await db.query<{ player_id: string; meta: Record<string, unknown> }>(`select player_id, meta from events where kind = $1 order by id`, [kind])).rows;

describe('share copy and verdicts', () => {
  it('writes the invitation exactly as specified', () => {
    expect(challengeText(365, 1)).toBe('I scored 365/700 at the Civic Arena on JOBBER #001. Think you can beat me?');
    expect(challengeText(0, 0)).toBe('I scored 0/700 at the Warehouse Gym on JOBBER #000. Think you can beat me?');
    expect(challengeText(150, 12)).toBe('I scored 150/700 at Union Hall on JOBBER #012. Think you can beat me?');
    expect(venueInSentence('Prime Time Live')).toBe('Prime Time Live');
  });

  it('calls wins, losses and draws with the margin', () => {
    expect(headToHead(400, 365)).toEqual({ kind: 'win', margin: 35, headline: 'You won by 35 points' });
    expect(headToHead(345, 365)).toEqual({ kind: 'loss', margin: 20, headline: 'You were 20 points short' });
    expect(headToHead(365, 365)).toEqual({ kind: 'draw', margin: 0, headline: 'Time-limit draw' });
    expect(headToHead(11, 10).headline).toBe('You won by 1 point');
  });

  it('accepts only well-formed codes, in any case', () => {
    for (let i = 0; i < 50; i++) expect(newChallengeCode()).toMatch(CODE_PATTERN);
    expect(parseChallengeCode(' 7k3mq9tz ')).toBe('7K3MQ9TZ');
    expect(parseChallengeCode('7K3MQ9T')).toBeNull(); // too short
    expect(parseChallengeCode('7K3MQ9TI')).toBeNull(); // I is not in the alphabet
    expect(parseChallengeCode('../../etc')).toBeNull();
    expect(parseChallengeCode(42)).toBeNull();
  });

  it('keeps only campaign tags, a referring host and a landing path', () => {
    expect(
      sanitizeSource({ utm_source: 'meta', utm_campaign: 'x'.repeat(300), referrer: 'l.facebook.com', landing: '/c/ABC?secret=1', evil: 'drop me', utm_medium: '\u0000' }),
    ).toEqual({ utm_source: 'meta', utm_campaign: 'x'.repeat(100), referrer: 'l.facebook.com', landing: '/c/ABC' });
    expect(sanitizeSource({ referrer: 'https://evil.example/<script>', landing: 'javascript:alert(1)' })).toEqual({});
    expect(sanitizeSource('nope')).toEqual({});
  });
});

describe('challenge flow', () => {
  it('A finishes and shares; B opens the link, plays the same show and sees the margin', async () => {
    const a = await newPlayer(db);
    const aStart = await startPlay(db, a.id, { mode: 'daily', src: { utm_source: 'meta', utm_campaign: 'launch' } });
    const aRes = await playThrough(a.id, aStart.playId, ['jobber', 'undercard']); // 10 + 25
    expect(aRes.score).toBe(35);
    expect(aRes.challengeCode).toMatch(CODE_PATTERN);
    // The code is stable: refreshing results never mints another.
    expect((await getResults(db, aStart.playId, a.id)).challengeCode).toBe(aRes.challengeCode);
    const code = aRes.challengeCode!;

    // The challenge is read from the stored play, not from anything in the URL.
    const c = await getChallenge(db, code.toLowerCase());
    expect(c).toMatchObject({ code, playId: aStart.playId, playerId: a.id, score: 35, venue: 'The Warehouse Gym', showNumber: aStart.show.number });

    // A opens the sheet and picks a target; a stranger can't record shares on A's play.
    await recordShare(db, aStart.playId, a.id, 'opened', 'sheet');
    await recordShare(db, aStart.playId, a.id, 'shared', 'sheet');
    const stranger = await newPlayer(db);
    await recordShare(db, aStart.playId, stranger.id, 'copied', 'copy');
    expect((await events('challenge_share')).map((e) => [e.player_id, e.meta.outcome, e.meta.method])).toEqual([
      [a.id, 'opened', 'sheet'],
      [a.id, 'shared', 'sheet'],
    ]);
    expect((await db.query(`select 1 from challenges where code = $1 and first_shared_at is not null`, [code])).rows).toHaveLength(1);

    // B arrives from WhatsApp with campaign tags on the link.
    const b = await newPlayer(db);
    const bStart = await startPlay(db, b.id, { mode: 'archive', number: c!.showNumber, challenge: code, src: { utm_source: 'whatsapp', landing: `/c/${code}` } });
    expect(bStart.show.id).toBe(aStart.show.id);
    expect(bStart.mode).toBe('daily'); // today's show plays as the daily
    expect(bStart.current).toBeNull(); // the timer has not started
    const bRes = await playThrough(b.id, bStart.playId, ['jobber', 'undercard', 'midcarder']); // 80
    expect(headToHead(bRes.score, c!.score).headline).toBe('You won by 45 points');
    expect(bRes.challengeCode).toMatch(CODE_PATTERN);
    expect(bRes.challengeCode).not.toBe(code); // B shares B's own result

    // Refreshing state and results never logs a second completion.
    for (let i = 0; i < 3; i++) {
      await getPlayState(db, bStart.playId, b.id);
      await getResults(db, bStart.playId, b.id);
    }
    const visits = await events('challenge_visit');
    expect(visits.map((v) => [v.player_id, v.meta.relation, v.meta.source])).toEqual([[b.id, 'new', 'whatsapp']]);
    const completes = await events('challenge_complete');
    expect(completes).toHaveLength(1);
    expect(completes[0]).toMatchObject({ player_id: b.id, meta: { code, score: 80, challenger_score: 35, source: 'whatsapp', challenge: code } });
    expect((await events('show_complete')).map((e) => e.player_id)).toEqual([a.id, b.id]);
    const starts = await events('show_start');
    expect(starts.map((s) => [s.player_id, s.meta.challenge])).toEqual([
      [a.id, null],
      [b.id, code],
    ]);
    // Original source and the friend referral are both kept.
    expect(await acquisitionSource(db, a.id)).toBe('meta');
    expect(await acquisitionSource(db, b.id)).toBe('whatsapp');
    const acq = (await db.query<{ acquisition: Record<string, string> }>(`select acquisition from players where id = $1`, [b.id])).rows[0].acquisition;
    expect(acq).toMatchObject({ utm_source: 'whatsapp', challenge: code, landing: `/c/${code}` });

    const s = await challengeStats(db);
    expect(s).toMatchObject({
      challengesCreated: 1,
      share: { sheetOpened: 1, sheetShared: 1, sheetDismissed: 0, linkCopied: 0, failed: 0 },
      visits: { total: 1, uniquePlayers: 1, newPlayers: 1 },
      starts: { total: 2, fromChallenge: 1 },
      completions: { total: 2, fromChallenge: 1, uniqueFromChallenge: 1, wins: 1, losses: 0, draws: 0 },
      playersAcquiredByChallenge: 1,
    });
  });

  it('calls a time-limit draw and a loss', async () => {
    const a = await newPlayer(db);
    const aStart = await startPlay(db, a.id, { mode: 'daily' });
    const code = (await playThrough(a.id, aStart.playId, ['midcarder'])).challengeCode!; // 45
    const c = await newPlayer(db);
    const cStart = await startPlay(db, c.id, { mode: 'archive', number: aStart.show.number!, challenge: code });
    const cRes = await playThrough(c.id, cStart.playId, [null, 'undercard', null, null, 'jobber', 'jobber', null]); // 25 + 10 + 10
    expect(headToHead(cRes.score, 45).headline).toBe('Time-limit draw');
    const d = await newPlayer(db);
    const dStart = await startPlay(db, d.id, { mode: 'archive', number: aStart.show.number!, challenge: code });
    const dRes = await playThrough(d.id, dStart.playId, ['undercard']);
    expect(headToHead(dRes.score, 45).headline).toBe('You were 20 points short');
    const s = await challengeStats(db);
    expect(s.completions).toMatchObject({ fromChallenge: 2, wins: 0, losses: 1, draws: 1 });
  });

  it('shows the comparison straight away when the friend already finished the show', async () => {
    const a = await newPlayer(db);
    const aStart = await startPlay(db, a.id, { mode: 'daily' });
    const code = (await playThrough(a.id, aStart.playId, ['jobber'])).challengeCode!;
    const b = await newPlayer(db);
    const bOwn = await startPlay(db, b.id, { mode: 'daily' });
    await playThrough(b.id, bOwn.playId, ['hall-of-famer']);
    const again = await startPlay(db, b.id, { mode: 'archive', number: aStart.show.number!, challenge: code });
    expect(again.playId).toBe(bOwn.playId);
    expect(again.status).toBe('complete');
    expect((await events('challenge_visit')).map((v) => v.meta.relation)).toEqual(['already-played']);
    expect(await events('challenge_complete')).toHaveLength(0); // finished before the link: not a challenge completion
  });

  it('resumes a run in progress and credits the challenge when it finishes', async () => {
    const a = await newPlayer(db);
    const aStart = await startPlay(db, a.id, { mode: 'daily' });
    const code = (await playThrough(a.id, aStart.playId, [])).challengeCode!;
    const e = await newPlayer(db);
    const eStart = await startPlay(db, e.id, { mode: 'daily' });
    await revealQuestion(db, eStart.playId, e.id, 0);
    await skipQuestion(db, eStart.playId, e.id, 0);
    const resumed = await startPlay(db, e.id, { mode: 'archive', number: aStart.show.number!, challenge: code });
    expect(resumed.playId).toBe(eStart.playId);
    expect(resumed.questions[0].status).toBe('skipped');
    expect((await events('challenge_visit')).map((v) => v.meta.relation)).toEqual(['in-progress']);
    for (let i = 1; i < resumed.total; i++) {
      await revealQuestion(db, eStart.playId, e.id, i);
      await skipQuestion(db, eStart.playId, e.id, i);
    }
    expect((await events('challenge_complete')).map((x) => x.player_id)).toEqual([e.id]);
  });

  it("handles the sender opening their own link", async () => {
    const a = await newPlayer(db);
    const aStart = await startPlay(db, a.id, { mode: 'daily' });
    const code = (await playThrough(a.id, aStart.playId, ['jobber'])).challengeCode!;
    const own = await startPlay(db, a.id, { mode: 'archive', number: aStart.show.number!, challenge: code });
    expect(own.playId).toBe(aStart.playId);
    expect(own.status).toBe('complete');
    expect((await events('challenge_visit')).map((v) => v.meta.relation)).toEqual(['own']);
    expect((await db.query<{ challenge_code: string | null }>(`select challenge_code from plays where id = $1`, [aStart.playId])).rows[0].challenge_code).toBeNull();
  });

  it('works after the daily reset without touching the friend’s streak, today’s show or daily stats', async () => {
    const saved = process.env.NEXT_PUBLIC_LAUNCH_DATE;
    process.env.NEXT_PUBLIC_LAUNCH_DATE = addDays(todayKey(), -10);
    try {
      // Yesterday: A played the daily and sent the link.
      const yesterday = await createDailyShow(db, addDays(todayKey(), -1));
      await ensureDailyShow(db, todayKey());
      const a = await newPlayer(db);
      const aStart = await startPlay(db, a.id, { mode: 'archive', number: yesterday.number! });
      await db.query(`update plays set mode = 'daily' where id = $1`, [aStart.playId]); // as if played on the day
      const aRes = await playThrough(a.id, aStart.playId, ['jobber', 'jobber']);
      const code = aRes.challengeCode!;
      const dailyPlayersBefore = aRes.comparison!.players;

      // Today: B opens it after the reset and plays yesterday's card as a replay.
      const b = await newPlayer(db);
      const bStart = await startPlay(db, b.id, { mode: 'archive', number: yesterday.number!, challenge: code });
      expect(bStart.show.id).toBe(yesterday.id);
      expect(bStart.mode).toBe('archive');
      const bRes = await playThrough(b.id, bStart.playId, ['undercard', 'undercard']);
      expect(headToHead(bRes.score, aRes.score).headline).toBe('You won by 30 points');
      expect(bRes.challengeCode).toMatch(CODE_PATTERN); // B can pass the old show on too

      expect(await dailyDates(db, b.id)).toEqual([]); // no streak credit for a replay
      expect((await getResults(db, aStart.playId, a.id)).comparison!.players).toBe(dailyPlayersBefore); // daily stats untouched
      const today = await startPlay(db, b.id, { mode: 'daily' }); // today's show is still fresh
      expect(today.show.id).not.toBe(yesterday.id);
      expect(today.status).toBe('active');
      expect(today.questions.every((q) => q.status === 'pending')).toBe(true);
      expect((await events('challenge_complete')).map((x) => x.meta.mode)).toEqual(['archive']);
    } finally {
      if (saved === undefined) delete process.env.NEXT_PUBLIC_LAUNCH_DATE;
      else process.env.NEXT_PUBLIC_LAUNCH_DATE = saved;
    }
  });

  it('ignores unknown, malformed, mismatched and deleted links', async () => {
    expect(await getChallenge(db, 'not-a-code')).toBeNull();
    expect(await getChallenge(db, '7K3MQ9TZ')).toBeNull();
    const a = await newPlayer(db);
    const aStart = await startPlay(db, a.id, { mode: 'daily' });
    const code = (await playThrough(a.id, aStart.playId, [])).challengeCode!;

    // A code for one show can't be attached to another.
    const practice = await startPlay(db, a.id, { mode: 'practice', challenge: code });
    expect((await db.query<{ challenge_code: string | null }>(`select challenge_code from plays where id = $1`, [practice.playId])).rows[0].challenge_code).toBeNull();
    expect(await events('challenge_visit')).toHaveLength(0);
    // Dark Matches have no challenge link.
    expect((await playThrough(a.id, practice.playId, [])).challengeCode).toBeNull();

    // A bogus code just starts the show normally.
    const b = await newPlayer(db);
    const s = await startPlay(db, b.id, { mode: 'daily', challenge: 'ZZZZZZZZ' });
    expect(s.status).toBe('active');

    // If the play behind a link is removed, the link stops resolving.
    await db.query(`delete from plays where id = $1`, [aStart.playId]);
    expect(await getChallenge(db, code)).toBeNull();
  });
});
