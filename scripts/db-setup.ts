/**
 * Prepare the database: apply migrations, import the question bank, and create the daily
 * shows from the first show (#000, the day before launch) through today (later days are created as each day starts,
 * using content/lineup.json when it has that date). Safe to run again: questions are
 * upserted and existing shows are never changed.
 *
 *   DATABASE_URL=postgres://… npm run db:setup     (production)
 *   npm run db:setup                               (local PGlite in .data/)
 *
 * On Vercel this runs before every build (see vercel.json).
 */
import { createDb, migrate } from '../src/server/db/client';
import { seedContent, seedSchedule } from '../src/server/services/seed';
import { daysBetween, firstShowDate, todayKey } from '../src/game/time';

const db = await createDb();
console.log(`[db:setup] database: ${db.kind === 'pg' ? 'PostgreSQL from DATABASE_URL' : 'local PGlite'}`);
const applied = await migrate(db);
console.log(`[db:setup] migrations: ${applied.length ? applied.join(', ') : 'up to date'}`);
await seedContent(db, (m) => console.log(`[db:setup] ${m}`));
const days = daysBetween(firstShowDate(), todayKey()) + 1;
if (days > 0) await seedSchedule(db, { from: firstShowDate(), days }, (m) => console.log(`[db:setup] ${m}`));
else console.log(`[db:setup] the first show (${firstShowDate()}) is still ahead; shows are created as each day starts`);
process.exit(0);
