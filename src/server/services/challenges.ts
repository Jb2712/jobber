/**
 * "Beat my score" challenges.
 *
 * A challenge is a short public code that points at one completed daily-show play. Everything a
 * friend sees (show, score, venue) is read from that play, so a link can't be edited into a better
 * score. Codes never expire on their own; a link stops working only if its play or show is deleted.
 *
 * Analytics are first-party rows in the existing `events` table (see docs/ANALYTICS.md); nothing is
 * sent to a third party, and no answers are recorded in event data.
 */
import crypto from 'node:crypto';
import type { Db } from '../db/client';
import { milestoneFor } from '../../game/config';
import { logEvent } from './players';

/** Crockford base32 without I, L, O, U: easy to read aloud and never spells much. */
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const CODE_LENGTH = 8;
export const CODE_PATTERN = /^[0-9A-HJKMNP-TV-Z]{8}$/;

export function newChallengeCode(): string {
  const bytes = crypto.randomBytes(CODE_LENGTH);
  return Array.from(bytes, (b) => ALPHABET[b & 31]).join('');
}

/** Normalises a code from a URL (case-insensitive); null if it can't be one. */
export function parseChallengeCode(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const c = raw.trim().toUpperCase();
  return CODE_PATTERN.test(c) ? c : null;
}

export interface ChallengeInfo {
  code: string;
  playId: string;
  playerId: string;
  showId: number;
  showNumber: number;
  showDate: string;
  score: number;
  venue: string;
  rank: string;
}

const dateStr = (d: string | Date) => (typeof d === 'string' ? d.slice(0, 10) : d.toISOString().slice(0, 10));

/** The challenge behind a code, or null when the code is unknown or its play/show is gone. */
export async function getChallenge(db: Db, rawCode: unknown): Promise<ChallengeInfo | null> {
  const code = parseChallengeCode(rawCode);
  if (!code) return null;
  const r = (
    await db.query<{ play_id: string; player_id: string; score: number; status: string; show_id: number; number: number | null; show_date: string | Date | null; kind: string }>(
      `select p.id as play_id, p.player_id, p.score, p.status, s.id as show_id, s.number, s.show_date, s.kind
       from challenges c join plays p on p.id = c.play_id join shows s on s.id = p.show_id where c.code = $1`,
      [code],
    )
  ).rows[0];
  if (!r || r.status !== 'complete' || r.kind !== 'daily' || r.number == null || !r.show_date) return null;
  const m = milestoneFor(r.score);
  return { code, playId: r.play_id, playerId: r.player_id, showId: r.show_id, showNumber: r.number, showDate: dateStr(r.show_date), score: r.score, venue: m.venue, rank: m.rank };
}

/** The challenge code for a completed daily play, minted on first request (idempotent). */
export async function ensureChallenge(db: Db, playId: string): Promise<string> {
  for (let i = 0; i < 5; i++) {
    const existing = (await db.query<{ code: string }>(`select code from challenges where play_id = $1`, [playId])).rows[0];
    if (existing) return existing.code;
    // A code clash (or a concurrent mint for the same play) just goes round again.
    await db.query(`insert into challenges (code, play_id) values ($1, $2) on conflict do nothing`, [newChallengeCode(), playId]);
  }
  throw new Error('could not mint a challenge code');
}

export type ShareOutcome = 'opened' | 'shared' | 'copied' | 'dismissed' | 'failed';
const OUTCOMES = new Set<ShareOutcome>(['opened', 'shared', 'copied', 'dismissed', 'failed']);

/**
 * Records a tap on "Challenge a mate": the share sheet opening ("opened"), then a target being picked
 * ("shared") or the sheet closed ("dismissed"); or, on desktop, the link copied ("copied"); "failed" if
 * nothing worked. The first share or copy marks the challenge as created.
 */
export async function recordShare(db: Db, playId: string, playerId: string, outcome: unknown, method: unknown): Promise<{ ok: true }> {
  const o = OUTCOMES.has(outcome as ShareOutcome) ? (outcome as ShareOutcome) : 'failed';
  const row = (
    await db.query<{ code: string; number: number | null }>(
      `select c.code, s.number from challenges c join plays p on p.id = c.play_id join shows s on s.id = p.show_id where c.play_id = $1 and p.player_id = $2`,
      [playId, playerId],
    )
  ).rows[0];
  if (!row) return { ok: true };
  if (o === 'shared' || o === 'copied') await db.query(`update challenges set first_shared_at = now() where code = $1 and first_shared_at is null`, [row.code]);
  await logEvent(db, 'challenge_share', playerId, { code: row.code, show: row.number, outcome: o, method: method === 'sheet' ? 'sheet' : 'copy' });
  return { ok: true };
}

// ------------------------------------------------------------------ attribution

const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'] as const;
export type Source = Partial<Record<(typeof UTM_KEYS)[number] | 'referrer' | 'landing', string>>;

const clean = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f]/g, '').trim().slice(0, max) : '');

/** Keeps only campaign tags, the referring site's host and the landing path, trimmed. */
export function sanitizeSource(raw: unknown): Source {
  if (!raw || typeof raw !== 'object') return {};
  const r = raw as Record<string, unknown>;
  const out: Source = {};
  for (const k of UTM_KEYS) {
    const v = clean(r[k], 100);
    if (v) out[k] = v;
  }
  const ref = clean(r.referrer, 100).toLowerCase();
  if (/^[a-z0-9.-]+$/.test(ref)) out.referrer = ref;
  const landing = clean(r.landing, 120).split('?')[0];
  if (landing.startsWith('/')) out.landing = landing;
  return out;
}

/**
 * Stores how a player first arrived, once: campaign tags (ads, creators), the referring site, and the
 * friend's challenge if that was the way in. Later visits never overwrite it, so the original source
 * and the friend who brought someone in stay separate (the per-play referral is plays.challenge_code).
 */
export async function recordAcquisition(db: Db, playerId: string, src: Source, challengeCode: string | null) {
  const acq = { ...src, ...(challengeCode ? { challenge: challengeCode } : {}), at: new Date().toISOString() };
  // Players who were already playing before attribution existed are marked legacy, not "direct".
  await db.query(
    `update players set acquisition = case when exists (select 1 from plays where player_id = $1) then jsonb_build_object('legacy', true, 'at', now()) else $2::jsonb end
     where id = $1 and acquisition is null`,
    [playerId, JSON.stringify(acq)],
  );
}

/** The original source to tag events with: a campaign, a friend's challenge, a referring site, or direct. */
export async function acquisitionSource(db: Db, playerId: string): Promise<string> {
  const a = (await db.query<{ acquisition: Record<string, string> | string | null }>(`select acquisition from players where id = $1`, [playerId])).rows[0]?.acquisition;
  const acq = typeof a === 'string' ? (JSON.parse(a) as Record<string, string>) : a;
  if (!acq || acq.legacy) return 'unknown';
  return acq.utm_source ?? (acq.challenge ? 'challenge' : acq.referrer ? `ref:${acq.referrer}` : 'direct');
}
