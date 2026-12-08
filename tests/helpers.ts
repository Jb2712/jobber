import { createDb, migrate, setDb, type Db } from '../src/server/db/client';
import type { ContentQuestion } from '../src/content/schema';
import { importQuestions } from '../src/server/services/content';
import { createPlayer } from '../src/server/services/players';

const CATS = ['championships', 'wrestlemania', 'royal-rumble', 'history', 'tag-teams', 'factions', 'video-games', 'attitude-era', 'nxt', 'womens', 'managers', 'events'] as const;
const TIERS = ['jobber', 'undercard', 'midcarder', 'main-eventer', 'world-champion', 'hall-of-famer'] as const;

export function fixtureQuestion(i: number, over: Partial<ContentQuestion> = {}): ContentQuestion {
  return {
    id: `fixture-q-${i}`,
    text: `Name a fixture wrestler number ${i}.`,
    scope: 'Test scope line.',
    explanation: 'Test explanation for the fixture question.',
    category: CATS[i % CATS.length],
    themes: i % 2 ? ['attitude-era'] : ['wrestlemania'],
    difficulty: (i % 5) + 1,
    cutoff: null,
    status: 'verified',
    sources: [{ url: `https://example.org/source-${i}`, title: 'Fixture source', accessed: '2026-12-08' }],
    verification: { method: 'fixture', date: '2026-12-08', by: 'tests' },
    answers: TIERS.map((t, j) => ({ name: `Wrestler ${i}-${j} ${t}`, aliases: j === 0 ? [`Alias Q${i}`] : [], est: t, key: `fx-${i}-${j}` })),
    ...over,
  } as ContentQuestion;
}

export async function freshDb(nQuestions = 30): Promise<Db> {
  process.env.PGLITE_DIR = 'memory://';
  const db = await createDb();
  await migrate(db);
  const qs = Array.from({ length: nQuestions }, (_, i) => fixtureQuestion(i));
  await importQuestions(db, qs, {}, { poolFor: (q) => (Number(q.id.split('-').pop()) % 5 === 4 ? 'practice' : 'daily') });
  setDb(db);
  return db;
}

export async function newPlayer(db: Db) {
  return createPlayer(db);
}
