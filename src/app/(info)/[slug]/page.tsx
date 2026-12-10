import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { BRAND, TIERS, MILESTONES, QUESTION_SECONDS } from '@/game/config';
import { TierChip } from '@/components/ui/PixelIcon';
import { getDb } from '@/server/db/client';

type Page = { title: string; description: string; body: () => React.ReactNode | Promise<React.ReactNode> };

const PAGES: Record<string, Page> = {
  'how-to-play': {
    title: 'How to Play',
    description: `How ${BRAND.name} works: seven open questions, ${QUESTION_SECONDS} seconds each, rarer answers score more.`,
    body: () => (
      <>
        <p>Every day at 6am GMT a new show goes live. Everyone gets the same seven questions in the same order.</p>
        <h2>The match</h2>
        <ul>
          <li>Each question has many correct answers, such as &ldquo;Name a Royal Rumble winner&rdquo;. Give any one of them.</li>
          <li>You have {QUESTION_SECONDS} seconds. Wrong guesses cost nothing, so keep trying. Press Enter to lock in.</li>
          <li>Spelling does not have to be perfect, and nicknames and real names usually work. Very short names must be exact.</li>
          <li>Stuck? Skip. A skip scores zero but saves time.</li>
          <li>Answers stay hidden until you finish, so nobody can spoil the show.</li>
        </ul>
        <h2>Scoring</h2>
        <p>The rarer your answer, the more points it earns:</p>
        <ul>
          {TIERS.map((t) => (
            <li key={t.key} className="flex items-center gap-2">
              <TierChip tier={t.key} points={t.points} /> <span>{t.call}</span>
            </li>
          ))}
        </ul>
        <p>Rarity starts as an editor estimate, guided by how often each wrestler&apos;s Wikipedia page is read. Once enough players have answered, we show measured answer shares too. Published scores are never changed silently; corrections are listed on the Corrections page.</p>
        <h2>The road to the main event</h2>
        <ul>
          {MILESTONES.map((m) => (
            <li key={m.key}>
              <strong>{m.threshold}+ points:</strong> {m.rank}, at {m.venue}.
            </li>
          ))}
        </ul>
      </>
    ),
  },
  about: {
    title: 'About',
    description: `${BRAND.name} is an independent, fan-made daily wrestling trivia game.`,
    body: () => (
      <>
        <p>
          {BRAND.name} is a daily trivia game for professional wrestling fans. {BRAND.slogan}: every show starts in a warehouse gym, and your knowledge decides whether you main-event the stadium.
        </p>
        <p>Every question is written and checked by hand against published sources, which are listed with each question after you play.</p>
        <p>{BRAND.disclaimer}</p>
      </>
    ),
  },
  privacy: {
    title: 'Privacy',
    description: `What ${BRAND.name} stores and why.`,
    body: () => (
      <>
        <p>You do not need an account to play. On your first answer we set one strictly necessary cookie that holds a random player ID, so we can save your progress and stop a show being played twice.</p>
        <h2>What we store</h2>
        <ul>
          <li>Your random player ID, a generated ring name, and your answers and scores.</li>
          <li>Short-lived request logs (IP address) used only for rate limiting and abuse prevention.</li>
          <li>Your sound preference, stored in your own browser.</li>
          <li>
            Simple usage counts kept in our own database: when you start or finish a show, and when you share, open or finish a challenge link. These hold your random player ID, the show number and scores, never your
            answers.
          </li>
          <li>
            Where you first came from: campaign tags in the link (the <code>utm_</code> ones), the name of the site that sent you, or the friend&rsquo;s challenge you opened. Held in your browser for that tab until you
            start a show, then stored once with your player ID.
          </li>
        </ul>
        <h2>Challenge links</h2>
        <p>A &ldquo;Challenge a mate&rdquo; link shows whoever opens it your score, venue and show number for that show. It never shows your answers.</p>
        <p>We do not sell data, run advertising trackers, or use third-party analytics.</p>
        <p>To delete your data, clear the cookie for this site; your guest record is then no longer linked to you.</p>
      </>
    ),
  },
  terms: {
    title: 'Terms',
    description: `Terms of use for ${BRAND.name}.`,
    body: () => (
      <>
        <p>{BRAND.name} is provided free, as is, for personal entertainment. Please play fairly: automated play and attempts to break the game are not allowed.</p>
        <p>{BRAND.disclaimer}</p>
        <p>Wrestler names and event names are used only to identify factual subjects of trivia questions.</p>
      </>
    ),
  },
  corrections: {
    title: 'Corrections',
    description: 'Every change we have made to a published question.',
    body: async () => {
      const db = await getDb();
      const rows = (await db.query<{ id: number; reason: string; created_at: string }>(`select id, reason, created_at from corrections order by created_at desc limit 200`)).rows;
      return (
        <>
          <p>If you think an answer was wrongly rejected, flag it from your results screen. An editor reviews every flag. When we accept one, we fix the question and re-score the affected plays. Scores only ever go up.</p>
          <h2>Correction log</h2>
          {rows.length === 0 ? <p>No corrections have been needed yet.</p> : (
            <ul>
              {rows.map((r) => (
                <li key={r.id}>
                  {new Date(r.created_at).toISOString().slice(0, 10)}: {r.reason}
                </li>
              ))}
            </ul>
          )}
        </>
      );
    },
  },
};

export const dynamicParams = false;
export function generateStaticParams() {
  return Object.keys(PAGES).filter((s) => s !== 'corrections').map((slug) => ({ slug })).concat([{ slug: 'corrections' }]);
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const p = PAGES[(await params).slug];
  return p ? { title: p.title, description: p.description } : {};
}

export default async function InfoPage({ params }: { params: Promise<{ slug: string }> }) {
  const p = PAGES[(await params).slug];
  if (!p) notFound();
  return (
    <article className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="poster mb-6 text-5xl">{p.title}</h1>
      <div className="prose-jobber">{await p.body()}</div>
    </article>
  );
}
