import type { Metadata } from 'next';
import Link from 'next/link';
import { getDb } from '@/server/db/client';
import { currentPlayer } from '@/server/request';
import { dateStr } from '@/server/services/content';
import { todayKey, formatShowDate, padShowNumber } from '@/game/time';
import { milestoneFor } from '@/game/config';

export const metadata: Metadata = { title: 'The Tape Library', description: 'Every past JOBBER show, ready to replay.' };
export const dynamic = 'force-dynamic';

export default async function TapeLibrary() {
  const db = await getDb();
  const shows = (
    await db.query<{ id: number; number: number; show_date: string; title: string | null }>(
      `select id, number, show_date, title from shows where kind = 'daily' and status = 'published' and show_date < $1 order by number desc limit 400`,
      [todayKey()],
    )
  ).rows;
  const player = await currentPlayer(db);
  const plays = player
    ? new Map((await db.query<{ show_id: number; score: number; status: string }>(`select show_id, score, status from plays where player_id = $1`, [player.id])).rows.map((p) => [p.show_id, p]))
    : new Map();
  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <p className="kicker">Archive</p>
      <h1 className="poster mb-2 text-5xl">The Tape Library</h1>
      <p className="mb-6 text-cream-dim">Missed a show? Every past card is here. Replays count toward your record, but not the daily streak.</p>
      {shows.length === 0 ? (
        <p className="slab p-6 text-cream-dim">No tapes on the shelf yet. Come back after the first show airs.</p>
      ) : (
        <ul className="grid gap-2 sm:grid-cols-2">
          {shows.map((s) => {
            const p = plays.get(s.id);
            const d = dateStr(s.show_date)!;
            return (
              <li key={s.id}>
                <Link href={`/tape-library/${s.number}`} className="slab flex items-center gap-3 p-3 hover:bg-ink-3">
                  <span className="poster w-16 text-3xl text-gold">#{padShowNumber(s.number)}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-display font-bold uppercase tracking-wide">{s.title ?? formatShowDate(d, { weekday: 'long' })}</span>
                    <span className="block text-sm text-cream-dim">{formatShowDate(d, { day: 'numeric', month: 'short', year: 'numeric' })}</span>
                  </span>
                  <span className="text-right text-sm">
                    {p?.status === 'complete' ? (
                      <>
                        <span className="block font-bold tabular-nums text-cream">{p.score}</span>
                        <span className="block text-xs text-muted">{milestoneFor(p.score).rank}</span>
                      </>
                    ) : p ? (
                      <span className="text-gold">Resume</span>
                    ) : (
                      <span className="text-muted">Unplayed</span>
                    )}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
