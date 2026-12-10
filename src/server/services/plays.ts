/**
 * Server-authoritative play state machine.
 *
 *  pending --reveal--> active --answer(correct)--> correct
 *                        |----skip-------------> skipped
 *                        '----deadline passed--> timeout
 *
 * The browser only ever learns: the current question's text/scope, its own
 * attempts and outcomes, and server timestamps. Answer lists are released by
 * getResults() only once the play is complete.
 */
import crypto from 'node:crypto';
import type { Db } from '../db/client';
import {
  DEADLINE_GRACE_MS,
  MAX_ATTEMPTS_PER_QUESTION,
  MAX_ANSWER_LENGTH,
  MIN_SAMPLE_FOR_PERCENTAGES,
  PREROLL_SECONDS,
  QUESTION_SECONDS,
  TIER_BY_KEY,
  type TierKey,
} from '../../game/config';
import { matchAnswer } from '../../game/matcher';
import { normalize, sanitizeInput } from '../../game/normalize';
import { todayKey, showEndsAt } from '../../game/time';
import { didYouMeanIndex, matchIndexFor, type QuestionSnapshot } from './content';
import { didYouMean } from '../../game/didyoumean';
import { createPracticeShow, ensureDailyShow, getShow, getShowByNumber, type ShowRow } from './schedule';
import { evaluateAchievementsForPlay } from './achievements';
import { acquisitionSource, ensureChallenge, getChallenge, recordAcquisition, sanitizeSource } from './challenges';
import { logEvent } from './players';

export type PlayMode = 'daily' | 'archive' | 'practice';
export type QStatus = 'pending' | 'active' | 'correct' | 'skipped' | 'timeout';

/** Minutes after the 06:00 GMT reset that an unfinished daily play may still be completed for credit. */
export const DAILY_GRACE_MINUTES = 30;

export class PlayError extends Error {
  constructor(public code: string, message?: string, public status = 400) {
    super(message ?? code);
  }
}

interface PlayRow {
  id: string;
  player_id: string;
  show_id: number;
  mode: PlayMode;
  status: 'active' | 'complete';
  position: number;
  score: number;
  started_at: Date | string;
  completed_at: Date | string | null;
  /** The friend's challenge this play was started from, if any. */
  challenge_code: string | null;
}

interface PQRow {
  play_id: string;
  position: number;
  revealed_at: Date | null;
  clock_starts_at: Date | null;
  deadline_at: Date | null;
  status: QStatus;
  entity_key: string | null;
  answer_text: string | null;
  tier: TierKey | null;
  points: number;
  fuzzy: boolean;
}

export interface QuestionStateDTO {
  position: number;
  status: QStatus;
  category?: string;
  tier?: TierKey;
  points?: number;
  answer?: string | null;
  typed?: string | null;
}

export interface CurrentQuestionDTO {
  position: number;
  text: string;
  scope: string;
  category: string;
  difficulty: number;
  status: QStatus;
  revealedAt: string;
  clockStartsAt: string;
  deadlineAt: string;
  attempts: { text: string; reason: string | null; result: string }[];
}

export interface PlayStateDTO {
  playId: string;
  mode: PlayMode;
  status: 'active' | 'complete';
  show: { id: number; number: number | null; date: string | null; title: string | null; special: string | null; theme: string | null };
  total: number;
  position: number;
  score: number;
  questions: QuestionStateDTO[];
  current: CurrentQuestionDTO | null;
  serverNow: string;
  creditNote?: string;
}

const iso = (d: Date | string | null) => (d ? new Date(d).toISOString() : '');

async function loadSnapshots(db: Db, showId: number): Promise<QuestionSnapshot[]> {
  const rows = (await db.query<{ snapshot: QuestionSnapshot | string }>(`select snapshot from show_questions where show_id = $1 order by position`, [showId])).rows;
  return rows.map((r) => (typeof r.snapshot === 'string' ? JSON.parse(r.snapshot) : r.snapshot));
}

async function getPlayRow(db: Db, playId: string, lock = false): Promise<PlayRow | null> {
  return (await db.query<PlayRow>(`select * from plays where id = $1 ${lock ? 'for update' : ''}`, [playId])).rows[0] ?? null;
}

async function ownPlay(db: Db, playId: string, playerId: string, lock = false): Promise<PlayRow> {
  if (!/^[0-9a-f-]{36}$/.test(playId)) throw new PlayError('not-found', 'Play not found', 404);
  const p = await getPlayRow(db, playId, lock);
  if (!p || p.player_id !== playerId) throw new PlayError('not-found', 'Play not found', 404);
  return p;
}

async function createPlay(db: Db, playerId: string, show: ShowRow, mode: PlayMode, challengeCode: string | null = null): Promise<string> {
  return db.tx(async (t) => {
    const existing = (await t.query<{ id: string }>(`select id from plays where player_id = $1 and show_id = $2`, [playerId, show.id])).rows[0];
    if (existing) return existing.id;
    const count = Number((await t.query<{ n: string }>(`select count(*)::text as n from show_questions where show_id = $1`, [show.id])).rows[0].n);
    if (!count) throw new PlayError('no-questions', 'This show has no questions yet', 409);
    const id = crypto.randomUUID();
    await t.query(`insert into plays (id, player_id, show_id, mode, challenge_code) values ($1,$2,$3,$4,$5) on conflict (player_id, show_id) do nothing`, [
      id, playerId, show.id, mode, challengeCode,
    ]);
    const row = (await t.query<{ id: string }>(`select id from plays where player_id = $1 and show_id = $2`, [playerId, show.id])).rows[0];
    if (row.id === id) {
      for (let i = 0; i < count; i++) await t.query(`insert into play_questions (play_id, position) values ($1,$2)`, [id, i]);
    }
    return row.id;
  });
}

/**
 * Start (or resume) a play. Daily: today's show. Archive: a past show by number (today's number plays
 * as the daily). Practice: a fresh Dark Match. `challenge` is the code of a friend's challenge for that
 * same show, and `src` the campaign tags the player arrived with; both are only used for attribution.
 */
export async function startPlay(
  db: Db,
  playerId: string,
  opts: { mode: PlayMode; number?: number; theme?: string | null; challenge?: string | null; src?: unknown },
): Promise<PlayStateDTO> {
  let show: ShowRow | null = null;
  let mode = opts.mode;
  if (mode === 'daily') {
    show = await ensureDailyShow(db, todayKey());
    if (!show) throw new PlayError('no-show', "Today's show isn't ready yet", 503);
  } else if (mode === 'archive') {
    if (opts.number == null || !Number.isInteger(opts.number) || opts.number < 0) throw new PlayError('bad-request', 'Missing show number');
    show = await getShowByNumber(db, opts.number);
    const today = todayKey();
    if (!show || !show.show_date || show.show_date > today) throw new PlayError('not-found', 'That tape is not in the library', 404);
    if (show.show_date === today) mode = 'daily';
  } else {
    show = await createPracticeShow(db, playerId, opts.theme ?? null).catch((e) => {
      if ((e as Error).message === 'not-enough-questions') throw new PlayError('not-enough-questions', 'Not enough questions in that theme yet', 409);
      throw e;
    });
  }
  const challenge = opts.challenge ? await getChallenge(db, opts.challenge) : null;
  const forThisShow = challenge && challenge.showId === show.id ? challenge : null;
  const own = forThisShow?.playerId === playerId;
  const before = (await db.query<{ status: string }>(`select status from plays where player_id = $1 and show_id = $2`, [playerId, show.id])).rows[0];
  await recordAcquisition(db, playerId, sanitizeSource(opts.src), forThisShow && !own ? forThisShow.code : null);
  const playId = await createPlay(db, playerId, show, mode, forThisShow && !own ? forThisShow.code : null);
  // A run already under way when the friend's link was opened finishes as that friend's challenge.
  if (forThisShow && !own && before?.status === 'active')
    await db.query(`update plays set challenge_code = $2 where id = $1 and challenge_code is null and status = 'active'`, [playId, forThisShow.code]);
  if (forThisShow) {
    const relation = own ? 'own' : !before ? 'new' : before.status === 'complete' ? 'already-played' : 'in-progress';
    await logEvent(db, 'challenge_visit', playerId, { code: forThisShow.code, show: show.number, relation, source: await acquisitionSource(db, playerId) });
  }
  return getPlayState(db, playId, playerId);
}

/** Shared fields for play events: show, mode, the friend's challenge (if any) and the original source. */
async function playEventMeta(db: Db, play: PlayRow): Promise<Record<string, unknown>> {
  const show = await getShow(db, play.show_id);
  return { show: show?.number ?? null, mode: play.mode, challenge: play.challenge_code ?? null, source: await acquisitionSource(db, play.player_id) };
}

/** Resolve an expired active question as a timeout. Returns true if changed. */
async function expireIfNeeded(db: Db, play: PlayRow, total: number, now = Date.now()): Promise<boolean> {
  if (play.status !== 'active') return false;
  const pq = (await db.query<PQRow>(`select * from play_questions where play_id = $1 and position = $2`, [play.id, play.position])).rows[0];
  if (!pq || pq.status !== 'active' || !pq.deadline_at) return false;
  if (now <= new Date(pq.deadline_at).getTime() + DEADLINE_GRACE_MS) return false;
  await db.query(`update play_questions set status = 'timeout', points = 0, tier = 'botch', resolved_at = now() where play_id = $1 and position = $2 and status = 'active'`, [play.id, play.position]);
  await maybeComplete(db, play, total);
  return true;
}

async function maybeComplete(db: Db, play: PlayRow, total: number) {
  if (play.position < total - 1) return;
  const open = Number(
    (await db.query<{ n: string }>(`select count(*)::text as n from play_questions where play_id = $1 and status in ('pending','active')`, [play.id])).rows[0].n,
  );
  if (open > 0) return;
  const score = Number((await db.query<{ s: string }>(`select coalesce(sum(points),0)::text as s from play_questions where play_id = $1`, [play.id])).rows[0].s);
  const upd = await db.query(`update plays set status = 'complete', score = $2, completed_at = now() where id = $1 and status = 'active'`, [play.id, score]);
  if (upd.rowCount) {
    play.status = 'complete';
    play.score = score;
    await evaluateAchievementsForPlay(db, play.player_id, play.id).catch((e) => console.error('[achievements]', e));
    // Logged only here, at the one-time switch to complete, so refreshing a result never counts again.
    const meta = await playEventMeta(db, play);
    await logEvent(db, 'show_complete', play.player_id, { ...meta, score });
    if (play.challenge_code) {
      const theirs = (await db.query<{ score: number }>(`select p.score from challenges c join plays p on p.id = c.play_id where c.code = $1`, [play.challenge_code])).rows[0];
      await logEvent(db, 'challenge_complete', play.player_id, { ...meta, code: play.challenge_code, score, challenger_score: theirs?.score ?? null });
    }
  }
}

/** A daily play left unfinished well past the reset no longer counts as a daily result. */
async function applyDailyCutoff(db: Db, play: PlayRow, show: ShowRow): Promise<string | undefined> {
  if (play.mode !== 'daily' || play.status !== 'active' || !show.show_date) return;
  const cutoff = showEndsAt(show.show_date) + DAILY_GRACE_MINUTES * 60_000;
  if (Date.now() > cutoff) {
    await db.query(`update plays set mode = 'archive' where id = $1 and mode = 'daily'`, [play.id]);
    play.mode = 'archive';
    return 'This show ended at 6am GMT, so this run now counts as a Tape Library replay.';
  }
}

export async function getPlayState(db: Db, playId: string, playerId: string): Promise<PlayStateDTO> {
  const play = await ownPlay(db, playId, playerId);
  const show = (await getShow(db, play.show_id))!;
  const snaps = await loadSnapshots(db, play.show_id);
  const creditNote = await applyDailyCutoff(db, play, show);
  await expireIfNeeded(db, play, snaps.length);
  return buildState(db, play, show, snaps, creditNote);
}

async function buildState(db: Db, play: PlayRow, show: ShowRow, snaps: QuestionSnapshot[], creditNote?: string): Promise<PlayStateDTO> {
  const pqs = (await db.query<PQRow>(`select * from play_questions where play_id = $1 order by position`, [play.id])).rows;
  const fresh = (await getPlayRow(db, play.id))!;
  const questions: QuestionStateDTO[] = pqs.map((pq) => {
    const snap = snaps[pq.position];
    const resolved = pq.status === 'correct' || pq.status === 'skipped' || pq.status === 'timeout';
    const dto: QuestionStateDTO = { position: pq.position, status: pq.status };
    if (pq.status !== 'pending') dto.category = snap.category;
    if (resolved) {
      dto.tier = (pq.tier ?? 'botch') as TierKey;
      dto.points = pq.points;
      dto.answer = pq.status === 'correct' ? snap.answers.find((a) => a.k === pq.entity_key)?.n ?? null : null;
      dto.typed = pq.answer_text;
    }
    return dto;
  });
  let current: CurrentQuestionDTO | null = null;
  const cur = pqs[fresh.position];
  if (cur && cur.status !== 'pending') {
    const snap = snaps[cur.position];
    const attempts = (
      await db.query<{ raw: string; reason: string | null; result: string }>(
        `select raw, reason, result from attempts where play_id = $1 and position = $2 order by id`,
        [play.id, cur.position],
      )
    ).rows;
    current = {
      position: cur.position,
      text: snap.text,
      scope: snap.scope,
      category: snap.category,
      difficulty: snap.difficulty,
      status: cur.status,
      revealedAt: iso(cur.revealed_at),
      clockStartsAt: iso(cur.clock_starts_at),
      deadlineAt: iso(cur.deadline_at),
      attempts: attempts.map((a) => ({ text: a.raw, reason: a.reason, result: a.result })),
    };
  }
  return {
    playId: play.id,
    mode: fresh.mode,
    status: fresh.status,
    show: { id: show.id, number: show.number, date: show.show_date, title: show.title, special: show.special, theme: show.theme },
    total: snaps.length,
    position: fresh.position,
    score: fresh.score,
    questions,
    current,
    serverNow: new Date().toISOString(),
    creditNote,
  };
}

/** Reveal question `position` (must be the next unrevealed one). Idempotent. */
export async function revealQuestion(db: Db, playId: string, playerId: string, position: number): Promise<PlayStateDTO> {
  await db.tx(async (t) => {
    const play = await ownPlay(t, playId, playerId, true);
    const snaps = await loadSnapshots(t, play.show_id);
    await expireIfNeeded(t, play, snaps.length);
    if (play.status !== 'active') return;
    if (!Number.isInteger(position) || position < 0 || position >= snaps.length) throw new PlayError('bad-request', 'Bad position');
    const pqs = (await t.query<PQRow>(`select * from play_questions where play_id = $1 order by position`, [playId])).rows;
    const target = pqs[position];
    if (target.status !== 'pending') return; // already revealed: idempotent
    const unresolvedBefore = pqs.slice(0, position).some((p) => p.status === 'pending' || p.status === 'active');
    if (unresolvedBefore) throw new PlayError('out-of-order', 'Finish the current question first', 409);
    const now = Date.now();
    const clock = now + PREROLL_SECONDS * 1000;
    const deadline = clock + QUESTION_SECONDS * 1000;
    await t.query(
      `update play_questions set status = 'active', revealed_at = $3, clock_starts_at = $4, deadline_at = $5 where play_id = $1 and position = $2 and status = 'pending'`,
      [playId, position, new Date(now), new Date(clock), new Date(deadline)],
    );
    await t.query(`update plays set position = $2 where id = $1`, [playId, position]);
    if (position === 0) await logEvent(t, 'show_start', playerId, await playEventMeta(t, play));
  });
  return getPlayState(db, playId, playerId);
}

export interface SubmitResult {
  result: 'correct' | 'incorrect' | 'late' | 'not-active';
  reason?: string;
  answer?: string;
  typed?: string;
  tier?: TierKey;
  points?: number;
  fuzzy?: boolean;
  /** For a name the game couldn't place: what the player probably meant (from every name in the game). */
  didYouMean?: string[];
  state: PlayStateDTO;
}

const REASON_COPY: Record<string, string> = {
  'not-on-list': 'not-on-list',
  unknown: 'unknown',
  ambiguous: 'ambiguous',
  empty: 'empty',
  repeat: 'repeat',
};

export async function submitAnswer(
  db: Db,
  playId: string,
  playerId: string,
  input: { position: number; answer: unknown; clientId: unknown },
): Promise<SubmitResult> {
  const raw = sanitizeInput(input.answer, MAX_ANSWER_LENGTH);
  const clientId = typeof input.clientId === 'string' && /^[A-Za-z0-9_-]{6,64}$/.test(input.clientId) ? input.clientId : null;
  if (!clientId) throw new PlayError('bad-request', 'Missing request id');
  const position = Number(input.position);

  const out = await db.tx(async (t) => {
    const play = await ownPlay(t, playId, playerId, true);
    const show = (await getShow(t, play.show_id))!;
    await applyDailyCutoff(t, play, show);
    const snaps = await loadSnapshots(t, play.show_id);

    // Idempotency: a retried request returns the original outcome.
    const prior = (await t.query<{ result: string; reason: string | null; raw: string; entity_key: string | null }>(
      `select result, reason, raw, entity_key from attempts where play_id = $1 and client_id = $2`,
      [playId, clientId],
    )).rows[0];
    if (prior) {
      const pq = (await t.query<PQRow>(`select * from play_questions where play_id = $1 and position = $2`, [playId, position])).rows[0];
      const snap = snaps[position];
      return {
        result: prior.result as SubmitResult['result'],
        reason: prior.reason ?? undefined,
        typed: prior.raw,
        answer: prior.entity_key ? snap?.answers.find((a) => a.k === prior.entity_key)?.n : undefined,
        tier: prior.result === 'correct' ? (pq?.tier as TierKey) : undefined,
        points: prior.result === 'correct' ? pq?.points : undefined,
        fuzzy: pq?.fuzzy,
      };
    }

    if (play.status !== 'active' || position !== play.position) return { result: 'not-active' as const };
    const pq = (await t.query<PQRow>(`select * from play_questions where play_id = $1 and position = $2 for update`, [playId, position])).rows[0];
    if (!pq || pq.status !== 'active') return { result: 'not-active' as const };

    const now = Date.now();
    const normalized = normalize(raw);
    if (now > new Date(pq.deadline_at!).getTime() + DEADLINE_GRACE_MS) {
      await t.query(`insert into attempts (play_id, position, client_id, raw, normalized, result, reason) values ($1,$2,$3,$4,$5,'late','late')`, [playId, position, clientId, raw, normalized]);
      await expireIfNeeded(t, play, snaps.length, now);
      return { result: 'late' as const, reason: 'late', typed: raw };
    }
    const n = Number((await t.query<{ n: string }>(`select count(*)::text as n from attempts where play_id = $1 and position = $2`, [playId, position])).rows[0].n);
    if (n >= MAX_ATTEMPTS_PER_QUESTION) throw new PlayError('too-many-attempts', 'That is plenty of attempts for one question', 429);

    const snap = snaps[position];
    const idx = await matchIndexFor(t, `show:${play.show_id}:${position}`, snap);
    const m = matchAnswer(raw, idx);
    if (m.kind === 'correct') {
      const ans = snap.answers.find((a) => a.k === m.entityKey)!;
      const tier = ans.t;
      const points = TIER_BY_KEY[tier].points;
      await t.query(`insert into attempts (play_id, position, client_id, raw, normalized, result, entity_key) values ($1,$2,$3,$4,$5,'correct',$6)`, [playId, position, clientId, raw, normalized, m.entityKey]);
      await t.query(
        `update play_questions set status = 'correct', entity_key = $3, answer_text = $4, tier = $5, points = $6, fuzzy = $7, resolved_at = now() where play_id = $1 and position = $2`,
        [playId, position, m.entityKey, raw, tier, points, m.fuzzy],
      );
      await t.query(`update plays set score = score + $2 where id = $1`, [playId, points]);
      play.score += points;
      await maybeComplete(t, play, snaps.length);
      return { result: 'correct' as const, answer: ans.n, typed: raw, tier, points, fuzzy: m.fuzzy };
    }
    const reason = REASON_COPY[m.reason] ?? 'unknown';
    await t.query(`insert into attempts (play_id, position, client_id, raw, normalized, result, reason, entity_key) values ($1,$2,$3,$4,$5,'incorrect',$6,$7)`, [
      playId, position, clientId, raw, normalized, reason, m.kind === 'incorrect' && m.reason === 'not-on-list' ? m.entityKey ?? null : null,
    ]);
    let suggestions: string[] = [];
    if (m.reason === 'unknown' || m.reason === 'ambiguous') {
      const tried = new Set(
        (await t.query<{ normalized: string }>(`select normalized from attempts where play_id = $1 and position = $2`, [playId, position])).rows.map((r) => r.normalized),
      );
      suggestions = didYouMean(raw, await didYouMeanIndex(t)).filter((s) => !tried.has(normalize(s)));
    }
    return { result: 'incorrect' as const, reason, typed: raw, ...(suggestions.length ? { didYouMean: suggestions } : {}) };
  });
  const state = await getPlayState(db, playId, playerId);
  return { ...out, state };
}

export async function skipQuestion(db: Db, playId: string, playerId: string, position: number): Promise<PlayStateDTO> {
  await db.tx(async (t) => {
    const play = await ownPlay(t, playId, playerId, true);
    const snaps = await loadSnapshots(t, play.show_id);
    if (play.status !== 'active' || position !== play.position) return;
    const upd = await t.query(
      `update play_questions set status = 'skipped', tier = 'botch', points = 0, resolved_at = now() where play_id = $1 and position = $2 and status = 'active'`,
      [playId, position],
    );
    if (upd.rowCount) await maybeComplete(t, play, snaps.length);
  });
  return getPlayState(db, playId, playerId);
}

/** Find this player's play for a daily show (if any) without creating one. */
export async function findPlayForShow(db: Db, playerId: string, showId: number): Promise<{ id: string; status: string; score: number; mode: PlayMode } | null> {
  return (await db.query<{ id: string; status: string; score: number; mode: PlayMode }>(`select id, status, score, mode from plays where player_id = $1 and show_id = $2`, [playerId, showId])).rows[0] ?? null;
}

// ------------------------------------------------------------------ results

export interface ResultsAnswerDTO {
  name: string;
  tier: TierKey;
  points: number;
  /** Measured share of players (0–1) — only present once the sample is large enough. */
  share?: number;
}

export interface ResultsQuestionDTO {
  position: number;
  text: string;
  scope: string;
  explanation: string;
  category: string;
  sources: { url: string; title: string }[];
  status: QStatus;
  tier: TierKey;
  points: number;
  answer: string | null;
  typed: string | null;
  rejected: string[];
  answers: ResultsAnswerDTO[];
  sample: number;
  measured: boolean;
  correction?: { points: number; reason: string } | null;
}

export interface ResultsDTO {
  playId: string;
  mode: PlayMode;
  show: PlayStateDTO['show'];
  score: number;
  completedAt: string;
  questions: ResultsQuestionDTO[];
  comparison: { players: number; percentile: number | null; average: number | null } | null;
  /** Code for this result's "Beat my score" link (daily shows only). */
  challengeCode: string | null;
}

export async function getResults(db: Db, playId: string, playerId: string): Promise<ResultsDTO> {
  const play = await ownPlay(db, playId, playerId);
  if (play.status !== 'complete') throw new PlayError('not-complete', 'Finish the show to see the answers', 403);
  const show = (await getShow(db, play.show_id))!;
  const snaps = await loadSnapshots(db, play.show_id);
  const sq = (await db.query<{ position: number; question_id: string }>(`select position, question_id from show_questions where show_id = $1 order by position`, [play.show_id])).rows;
  const pqs = (await db.query<PQRow>(`select * from play_questions where play_id = $1 order by position`, [play.id])).rows;
  const rejected = (await db.query<{ position: number; raw: string }>(`select position, raw from attempts where play_id = $1 and result = 'incorrect' order by id`, [play.id])).rows;
  const corrections = (
    await db.query<{ position: number; points_after: number; reason: string }>(
      `select ca.position, ca.points_after, c.reason from correction_awards ca join corrections c on c.id = ca.correction_id where ca.play_id = $1`,
      [play.id],
    )
  ).rows;

  const questions: ResultsQuestionDTO[] = [];
  for (const pq of pqs) {
    const snap = snaps[pq.position];
    const qid = sq[pq.position]?.question_id;
    const freq = await answerFrequency(db, qid);
    const measured = freq.sample >= MIN_SAMPLE_FOR_PERCENTAGES;
    const answers = snap.answers
      .map((a) => ({
        name: a.n,
        tier: a.t as TierKey,
        points: TIER_BY_KEY[a.t].points,
        ...(measured ? { share: (freq.counts.get(a.k) ?? 0) / freq.sample } : {}),
      }))
      .sort((x, y) => y.points - x.points || x.name.localeCompare(y.name));
    const corr = corrections.find((c) => c.position === pq.position);
    questions.push({
      position: pq.position,
      text: snap.text,
      scope: snap.scope,
      explanation: snap.explanation,
      category: snap.category,
      sources: snap.sources,
      status: pq.status,
      tier: (pq.tier ?? 'botch') as TierKey,
      points: pq.points,
      answer: pq.status === 'correct' ? snap.answers.find((a) => a.k === pq.entity_key)?.n ?? null : null,
      typed: pq.answer_text,
      rejected: rejected.filter((r) => r.position === pq.position).map((r) => r.raw),
      answers,
      sample: freq.sample,
      measured,
      correction: corr ? { points: corr.points_after, reason: corr.reason } : null,
    });
  }

  let comparison: ResultsDTO['comparison'] = null;
  if (show.kind === 'daily') {
    const agg = (
      await db.query<{ n: string; below: string; avg: string | null }>(
        `select count(*)::text as n, count(*) filter (where score < $2)::text as below, avg(score)::text as avg
         from plays where show_id = $1 and status = 'complete' and mode = 'daily'`,
        [play.show_id, play.score],
      )
    ).rows[0];
    const n = Number(agg.n);
    comparison = {
      players: n,
      percentile: n >= MIN_SAMPLE_FOR_PERCENTAGES ? Math.round((Number(agg.below) / n) * 100) : null,
      average: n >= MIN_SAMPLE_FOR_PERCENTAGES && agg.avg ? Math.round(Number(agg.avg)) : null,
    };
  }

  return {
    playId: play.id,
    mode: play.mode,
    show: { id: show.id, number: show.number, date: show.show_date, title: show.title, special: show.special, theme: show.theme },
    score: play.score,
    completedAt: iso(play.completed_at),
    questions,
    comparison,
    // Minted with the results so the share URL is ready inside the click (navigator.share needs a user gesture).
    challengeCode: show.kind === 'daily' && show.number != null ? await ensureChallenge(db, play.id) : null,
  };
}

/** Measured answer frequency for a question across all completed plays that were asked it. */
export async function answerFrequency(db: Db, questionId: string | undefined): Promise<{ sample: number; counts: Map<string, number> }> {
  if (!questionId) return { sample: 0, counts: new Map() };
  const rows = (
    await db.query<{ entity_key: string | null; n: string }>(
      `select pq.entity_key, count(*)::text as n
       from play_questions pq
       join plays p on p.id = pq.play_id and p.status = 'complete'
       join show_questions sq on sq.show_id = p.show_id and sq.position = pq.position
       where sq.question_id = $1 and pq.status in ('correct','skipped','timeout')
       group by pq.entity_key`,
      [questionId],
    )
  ).rows;
  let sample = 0;
  const counts = new Map<string, number>();
  for (const r of rows) {
    sample += Number(r.n);
    if (r.entity_key) counts.set(r.entity_key, Number(r.n));
  }
  return { sample, counts };
}

// ----------------------------------------------------------------- disputes

export async function fileDispute(
  db: Db,
  playId: string,
  playerId: string,
  input: { position: number; text: unknown; comment?: unknown },
): Promise<{ ok: true }> {
  const play = await ownPlay(db, playId, playerId);
  const raw = sanitizeInput(input.text, MAX_ANSWER_LENGTH);
  const comment = sanitizeInput(input.comment ?? '', 280) || null;
  const normalized = normalize(raw);
  if (!normalized) throw new PlayError('bad-request', 'Nothing to dispute');
  const attempt = (
    await db.query<{ id: number }>(`select id from attempts where play_id = $1 and position = $2 and normalized = $3 and result in ('incorrect','late') limit 1`, [playId, input.position, normalized])
  ).rows[0];
  if (!attempt) throw new PlayError('bad-request', 'You can only dispute an answer you submitted');
  const count = Number((await db.query<{ n: string }>(`select count(*)::text as n from disputes where play_id = $1`, [playId])).rows[0].n);
  if (count >= 7) throw new PlayError('too-many', 'That is the limit of disputes for one show', 429);
  const qid = (await db.query<{ question_id: string }>(`select question_id from show_questions where show_id = $1 and position = $2`, [play.show_id, input.position])).rows[0]?.question_id;
  if (!qid) throw new PlayError('bad-request', 'Bad position');
  await db.query(
    `insert into disputes (play_id, player_id, show_id, position, question_id, raw, normalized, comment) values ($1,$2,$3,$4,$5,$6,$7,$8)
     on conflict (play_id, position, normalized) do nothing`,
    [playId, playerId, play.show_id, input.position, qid, raw, normalized, comment],
  );
  return { ok: true };
}
