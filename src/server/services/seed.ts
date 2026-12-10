/**
 * Seeding: import the JSON question bank into the database, assign question
 * pools (daily vs practice) and schedule daily shows.
 */
import type { Db } from '../db/client';
import { loadAllQuestions, loadDistractors, loadHeldQuestions, loadLineup } from '../../content/load';
import { loadPopularity } from '../../content/rarity';
import type { ContentQuestion } from '../../content/schema';
import { THEMES } from '../../game/config';
import { firstShowDate, todayKey, addDays, daysBetween } from '../../game/time';
import { importDistractors, importQuestions } from './content';
import { fillSchedule, seededRandom } from './schedule';

/** Choose which verified questions are reserved for practice (Dark Matches) rather than daily shows.
 *  Questions in the planned lineup (or held back for later daily shows) always stay in the daily pool. */
export function assignPools(questions: ContentQuestion[], dailyDays = 30, planned: Set<string> = new Set()): Map<string, 'daily' | 'practice'> {
  const all = questions.filter((q) => q.status === 'verified');
  const verified = all.filter((q) => !planned.has(q.id));
  const out = new Map<string, 'daily' | 'practice'>();
  const practiceTarget = Math.min(verified.length, Math.max(Math.min(28, Math.floor(all.length * 0.25)), all.length - dailyDays * 7));
  const rnd = seededRandom('pools-v1');
  const shuffled = verified.map((q) => ({ q, r: rnd() })).sort((a, b) => a.r - b.r).map((x) => x.q);
  const practice = new Set<string>();
  // 1) Give each theme a few practice questions so themed Dark Matches work on day one.
  for (const theme of Object.keys(THEMES)) {
    const have = shuffled.filter((q) => practice.has(q.id) && q.themes.includes(theme as never)).length;
    const want = Math.max(0, 3 - have);
    const pick = shuffled.filter((q) => !practice.has(q.id) && q.themes.includes(theme as never)).slice(0, want);
    for (const q of pick) if (practice.size < practiceTarget) practice.add(q.id);
  }
  // 2) Fill the rest, preferring easier/mid questions so daily shows keep their hardest material.
  for (const q of shuffled) {
    if (practice.size >= practiceTarget) break;
    practice.add(q.id);
  }
  for (const q of questions) out.set(q.id, practice.has(q.id) ? 'practice' : 'daily');
  return out;
}

export async function seedContent(db: Db, log: (m: string) => void = () => {}) {
  const questions = loadAllQuestions();
  const pools = assignPools(questions, 30, new Set([...Object.values(loadLineup()).flat(), ...loadHeldQuestions()]));
  const res = await importQuestions(db, questions, loadPopularity(), { poolFor: (q) => pools.get(q.id) ?? 'daily' });
  await importDistractors(db, loadDistractors());
  log(`imported ${res.upserted} questions, ${res.answers} answers`);
  return res;
}

export async function seedSchedule(db: Db, opts: { days?: number; from?: string } = {}, log: (m: string) => void = () => {}) {
  const from = opts.from ?? firstShowDate();
  const days = opts.days ?? Math.max(30, daysBetween(from, addDays(todayKey(), 14)) + 1);
  const r = await fillSchedule(db, from, days);
  log(`scheduled ${r.created.length} daily shows${r.failed ? ` (stopped: ${r.failed})` : ''}`);
  return r;
}

export async function autoSeedIfEmpty(db: Db) {
  const n = Number((await db.query<{ n: string }>('select count(*)::text as n from questions')).rows[0].n);
  if (n > 0) return;
  console.log('[seed] empty local database — importing content and scheduling shows');
  await seedContent(db, (m) => console.log(`[seed] ${m}`));
  await seedSchedule(db, {}, (m) => console.log(`[seed] ${m}`));
}
