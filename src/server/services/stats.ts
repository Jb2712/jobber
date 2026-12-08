import type { Db } from '../db/client';
import { ACHIEVEMENTS, HISTORY_CATEGORIES, computeStreaks, type AchievementStats } from '../../game/achievements';
import { MILESTONES, milestoneFor, TIER_BY_KEY, type TierKey } from '../../game/config';
import { todayKey } from '../../game/time';
import { dateStr, type QuestionSnapshot } from './content';

export interface CareerRecord {
  showsPlayed: number;
  dailyPlayed: number;
  currentStreak: number;
  longestStreak: number;
  bestScore: number;
  averageScore: number | null;
  correctPct: number | null;
  ranks: { rank: string; key: string; count: number }[];
  distribution: { from: number; to: number; count: number }[];
  categories: { category: string; asked: number; correct: number; points: number }[];
  rarest: { answer: string; tier: TierKey; question: string; showNumber: number | null; date: string | null }[];
  recent: { number: number | null; date: string | null; score: number; mode: string; playId: string }[];
  achievements: { key: string; unlockedAt: string | null; progress?: [number, number] }[];
}

export async function dailyDates(db: Db, playerId: string): Promise<string[]> {
  const rows = (
    await db.query<{ d: string | Date }>(
      `select distinct s.show_date as d from plays p join shows s on s.id = p.show_id
       where p.player_id = $1 and p.mode = 'daily' and p.status = 'complete' order by 1`,
      [playerId],
    )
  ).rows;
  return rows.map((r) => dateStr(r.d)!).filter(Boolean);
}

export async function achievementStats(db: Db, playerId: string, lastPlayId?: string): Promise<AchievementStats> {
  const agg = (
    await db.query<{ shows: string; daily: string; archive: string; practice: string; best: string | null }>(
      `select count(*) filter (where mode in ('daily','archive'))::text as shows,
              count(*) filter (where mode = 'daily')::text as daily,
              count(*) filter (where mode = 'archive')::text as archive,
              count(*) filter (where mode = 'practice')::text as practice,
              max(score) filter (where mode in ('daily','archive'))::text as best
       from plays where player_id = $1 and status = 'complete'`,
      [playerId],
    )
  ).rows[0];
  const hof = (
    await db.query<{ n: string }>(
      `select count(*)::text as n from play_questions pq join plays p on p.id = pq.play_id
       where p.player_id = $1 and pq.tier = 'hall-of-famer' and pq.status = 'correct'`,
      [playerId],
    )
  ).rows[0];
  const hist = (
    await db.query<{ n: string }>(
      `select count(*)::text as n from play_questions pq join plays p on p.id = pq.play_id
       join show_questions sq on sq.show_id = p.show_id and sq.position = pq.position
       where p.player_id = $1 and pq.status = 'correct' and (sq.snapshot->>'category') = any($2::text[])`,
      [playerId, HISTORY_CATEGORIES],
    )
  ).rows[0];
  const leagues = (await db.query<{ n: string }>(`select count(*)::text as n from league_members where player_id = $1 and not removed`, [playerId])).rows[0];
  const streaks = computeStreaks(await dailyDates(db, playerId), todayKey());
  let lastScore = 0;
  let lastAllCorrect = false;
  let lastFirstTier: string | null = null;
  if (lastPlayId) {
    const pqs = (await db.query<{ position: number; status: string; tier: string | null; points: number }>(`select position, status, tier, points from play_questions where play_id = $1 order by position`, [lastPlayId])).rows;
    lastScore = pqs.reduce((s, r) => s + r.points, 0);
    lastAllCorrect = pqs.length > 0 && pqs.every((r) => r.status === 'correct');
    lastFirstTier = pqs[0]?.tier ?? null;
  }
  return {
    showsCompleted: Number(agg.shows),
    dailyCompleted: Number(agg.daily),
    archiveCompleted: Number(agg.archive),
    practiceCompleted: Number(agg.practice),
    bestScore: Number(agg.best ?? 0),
    currentStreak: streaks.current,
    longestStreak: streaks.longest,
    lastScore,
    lastAllCorrect,
    lastFirstTier,
    hallOfFamerAnswers: Number(hof.n),
    historyCorrect: Number(hist.n),
    leagues: Number(leagues.n),
  };
}

export async function careerRecord(db: Db, playerId: string): Promise<CareerRecord> {
  const stats = await achievementStats(db, playerId);
  const plays = (
    await db.query<{ id: string; score: number; mode: string; number: number | null; show_date: string | Date | null }>(
      `select p.id, p.score, p.mode, s.number, s.show_date from plays p join shows s on s.id = p.show_id
       where p.player_id = $1 and p.status = 'complete' and p.mode in ('daily','archive') order by p.completed_at desc`,
      [playerId],
    )
  ).rows;
  const scores = plays.map((p) => p.score);
  const qAgg = (
    await db.query<{ asked: string; correct: string }>(
      `select count(*)::text as asked, count(*) filter (where pq.status = 'correct')::text as correct
       from play_questions pq join plays p on p.id = pq.play_id where p.player_id = $1 and p.status = 'complete' and p.mode in ('daily','archive')`,
      [playerId],
    )
  ).rows[0];
  const cats = (
    await db.query<{ category: string; asked: string; correct: string; points: string }>(
      `select sq.snapshot->>'category' as category, count(*)::text as asked,
              count(*) filter (where pq.status = 'correct')::text as correct, coalesce(sum(pq.points),0)::text as points
       from play_questions pq join plays p on p.id = pq.play_id
       join show_questions sq on sq.show_id = p.show_id and sq.position = pq.position
       where p.player_id = $1 and p.status = 'complete' group by 1 order by sum(pq.points) desc nulls last`,
      [playerId],
    )
  ).rows;
  const rare = (
    await db.query<{ entity_key: string; tier: TierKey; snapshot: QuestionSnapshot | string; number: number | null; show_date: string | Date | null }>(
      `select pq.entity_key, pq.tier, sq.snapshot, s.number, s.show_date from play_questions pq
       join plays p on p.id = pq.play_id join shows s on s.id = p.show_id
       join show_questions sq on sq.show_id = p.show_id and sq.position = pq.position
       where p.player_id = $1 and pq.status = 'correct' and p.status = 'complete'
       order by pq.points desc, pq.resolved_at desc limit 8`,
      [playerId],
    )
  ).rows;
  const unlocked = new Map(
    (await db.query<{ achievement: string; unlocked_at: Date }>(`select achievement, unlocked_at from player_achievements where player_id = $1`, [playerId])).rows.map((r) => [r.achievement, new Date(r.unlocked_at).toISOString()]),
  );
  const rankCounts = new Map<string, number>();
  for (const s of scores) rankCounts.set(milestoneFor(s).key, (rankCounts.get(milestoneFor(s).key) ?? 0) + 1);
  const distribution = [0, 100, 200, 300, 400, 500, 600].map((from) => ({
    from,
    to: from === 600 ? 700 : from + 99,
    count: scores.filter((s) => (from === 600 ? s >= 600 : s >= from && s < from + 100)).length,
  }));
  return {
    showsPlayed: stats.showsCompleted,
    dailyPlayed: stats.dailyCompleted,
    currentStreak: stats.currentStreak,
    longestStreak: stats.longestStreak,
    bestScore: stats.bestScore,
    averageScore: scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null,
    correctPct: Number(qAgg.asked) ? Math.round((Number(qAgg.correct) / Number(qAgg.asked)) * 100) : null,
    ranks: MILESTONES.map((m) => ({ rank: m.rank, key: m.key, count: rankCounts.get(m.key) ?? 0 })),
    distribution,
    categories: cats.map((c) => ({ category: c.category, asked: Number(c.asked), correct: Number(c.correct), points: Number(c.points) })),
    rarest: rare.map((r) => {
      const snap: QuestionSnapshot = typeof r.snapshot === 'string' ? JSON.parse(r.snapshot) : r.snapshot;
      return { answer: snap.answers.find((a) => a.k === r.entity_key)?.n ?? '?', tier: r.tier, question: snap.text, showNumber: r.number, date: dateStr(r.show_date) };
    }).filter((r) => TIER_BY_KEY[r.tier]?.points >= 45),
    recent: plays.slice(0, 10).map((p) => ({ number: p.number, date: dateStr(p.show_date), score: p.score, mode: p.mode, playId: p.id })),
    achievements: ACHIEVEMENTS.map((a) => ({ key: a.key, unlockedAt: unlocked.get(a.key) ?? null, progress: a.progress?.(stats) })),
  };
}
