import type { Db } from '../db/client';
import { ACHIEVEMENTS } from '../../game/achievements';
import { achievementStats } from './stats';

/** Award any newly earned trophies after a play completes. Returns newly unlocked keys. */
export async function evaluateAchievementsForPlay(db: Db, playerId: string, playId: string | null): Promise<string[]> {
  const stats = await achievementStats(db, playerId, playId ?? undefined);
  const have = new Set((await db.query<{ achievement: string }>(`select achievement from player_achievements where player_id = $1`, [playerId])).rows.map((r) => r.achievement));
  const fresh: string[] = [];
  for (const a of ACHIEVEMENTS) {
    if (have.has(a.key) || !a.test(stats)) continue;
    await db.query(`insert into player_achievements (player_id, achievement, play_id) values ($1,$2,$3) on conflict do nothing`, [playerId, a.key, playId]);
    fresh.push(a.key);
  }
  return fresh;
}

export async function achievementsForPlay(db: Db, playId: string): Promise<string[]> {
  return (await db.query<{ achievement: string }>(`select achievement from player_achievements where play_id = $1`, [playId])).rows.map((r) => r.achievement);
}
