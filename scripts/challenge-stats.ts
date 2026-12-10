/**
 * Prints the "Beat my score" funnel from the events table. Read-only.
 *
 *   npm run stats:challenges                         (local PGlite in .data/)
 *   DATABASE_URL=postgres://… npm run stats:challenges -- --days 7
 *   … -- --json                                      (machine-readable)
 *
 * See docs/ANALYTICS.md for what each line means.
 */
import { createDb } from '../src/server/db/client';
import { challengeStats } from '../src/server/services/challengeStats';

const args = process.argv.slice(2);
const di = args.indexOf('--days');
const days = di >= 0 ? Number(args[di + 1]) : undefined;
if (days !== undefined && !(days > 0)) {
  console.error('--days needs a positive number');
  process.exit(1);
}
const db = await createDb();
const s = await challengeStats(db, days);
if (args.includes('--json')) {
  console.log(JSON.stringify(s, null, 2));
  process.exit(0);
}
const row = (label: string, v: number | string) => console.log(`  ${label.padEnd(44, '.')} ${v}`);
console.log(`Challenge funnel ${s.since ? `since ${s.since}` : '(all time)'}`);
console.log('Sender');
row('Challenges created (first share or copy)', s.challengesCreated);
row('Share sheet opened', s.share.sheetOpened);
row('  ...target picked in the sheet', s.share.sheetShared);
row('  ...sheet closed without sharing', s.share.sheetDismissed);
row('Link copied (desktop / no sheet)', s.share.linkCopied);
row('Share failed (manual copy shown)', s.share.failed);
console.log('Friend');
row('Challenge link visits', s.visits.total);
row('  ...unique players', s.visits.uniquePlayers);
row('  ...had not played that show', s.visits.newPlayers);
row('  ...already finished it (straight to result)', s.visits.alreadyPlayed);
row('  ...part-way through it', s.visits.inProgress);
row('  ...opened their own link', s.visits.own);
row('Show starts (all)', s.starts.total);
row('  ...from a friend\'s challenge', s.starts.fromChallenge);
row('Show completions (all)', s.completions.total);
row('  ...from a friend\'s challenge', s.completions.fromChallenge);
row('  ...unique players', s.completions.uniqueFromChallenge);
row('  ...beat the challenger / short / draw', `${s.completions.wins} / ${s.completions.losses} / ${s.completions.draws}`);
row('New players whose first visit was a challenge', s.playersAcquiredByChallenge);
console.log('Completions by original source');
for (const r of s.completionsBySource) row(`  ${r.source}`, r.completions);
process.exit(0);
