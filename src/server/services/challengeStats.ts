/**
 * Challenge funnel totals from the first-party `events` table (see docs/ANALYTICS.md).
 * Every count is over events created in the window; "unique" counts distinct player IDs.
 */
import type { Db } from '../db/client';

export interface ChallengeStats {
  since: string | null;
  challengesCreated: number;
  share: { sheetOpened: number; sheetShared: number; sheetDismissed: number; linkCopied: number; failed: number };
  visits: { total: number; uniquePlayers: number; newPlayers: number; alreadyPlayed: number; inProgress: number; own: number };
  starts: { total: number; fromChallenge: number };
  completions: { total: number; fromChallenge: number; uniqueFromChallenge: number; wins: number; losses: number; draws: number };
  playersAcquiredByChallenge: number;
  completionsBySource: { source: string; completions: number }[];
}

const n = (v: unknown) => Number(v ?? 0);

export async function challengeStats(db: Db, days?: number): Promise<ChallengeStats> {
  const since = days ? new Date(Date.now() - days * 86_400_000).toISOString() : null;
  const p = [since];
  const win = `($1::timestamptz is null or created_at >= $1::timestamptz)`;
  const one = async (sql: string) => (await db.query<Record<string, unknown>>(sql, p)).rows[0];

  const created = await one(`select count(*) as c from challenges where first_shared_at is not null and ($1::timestamptz is null or first_shared_at >= $1::timestamptz)`);
  const share = await one(`
    select count(*) filter (where meta->>'method' = 'sheet' and meta->>'outcome' = 'opened') as opened,
           count(*) filter (where meta->>'method' = 'sheet' and meta->>'outcome' = 'shared') as shared,
           count(*) filter (where meta->>'method' = 'sheet' and meta->>'outcome' = 'dismissed') as dismissed,
           count(*) filter (where meta->>'outcome' = 'copied') as copied,
           count(*) filter (where meta->>'outcome' = 'failed') as failed
    from events where kind = 'challenge_share' and ${win}`);
  const visits = await one(`
    select count(*) as total, count(distinct player_id) as uniq,
           count(*) filter (where meta->>'relation' = 'new') as new,
           count(*) filter (where meta->>'relation' = 'already-played') as already,
           count(*) filter (where meta->>'relation' = 'in-progress') as progress,
           count(*) filter (where meta->>'relation' = 'own') as own
    from events where kind = 'challenge_visit' and ${win}`);
  const starts = await one(`
    select count(*) as total, count(*) filter (where meta->>'challenge' is not null) as challenge
    from events where kind = 'show_start' and ${win}`);
  const done = await one(`select count(*) as total from events where kind = 'show_complete' and ${win}`);
  const fromChallenge = await one(`
    select count(*) as total, count(distinct player_id) as uniq,
           count(*) filter (where (meta->>'score')::int > (meta->>'challenger_score')::int) as wins,
           count(*) filter (where (meta->>'score')::int < (meta->>'challenger_score')::int) as losses,
           count(*) filter (where (meta->>'score')::int = (meta->>'challenger_score')::int) as draws
    from events where kind = 'challenge_complete' and ${win}`);
  const acquired = await one(`select count(*) as c from players where acquisition ? 'challenge' and ($1::timestamptz is null or (acquisition->>'at')::timestamptz >= $1::timestamptz)`);
  const bySource = (
    await db.query<{ source: string | null; c: string }>(
      `select meta->>'source' as source, count(*) as c from events where kind = 'show_complete' and ${win} group by 1 order by 2 desc limit 20`,
      p,
    )
  ).rows;

  return {
    since,
    challengesCreated: n(created.c),
    share: { sheetOpened: n(share.opened), sheetShared: n(share.shared), sheetDismissed: n(share.dismissed), linkCopied: n(share.copied), failed: n(share.failed) },
    visits: { total: n(visits.total), uniquePlayers: n(visits.uniq), newPlayers: n(visits.new), alreadyPlayed: n(visits.already), inProgress: n(visits.progress), own: n(visits.own) },
    starts: { total: n(starts.total), fromChallenge: n(starts.challenge) },
    completions: {
      total: n(done.total),
      fromChallenge: n(fromChallenge.total),
      uniqueFromChallenge: n(fromChallenge.uniq),
      wins: n(fromChallenge.wins),
      losses: n(fromChallenge.losses),
      draws: n(fromChallenge.draws),
    },
    playersAcquiredByChallenge: n(acquired.c),
    completionsBySource: bySource.map((r) => ({ source: r.source ?? 'unknown', completions: n(r.c) })),
  };
}
