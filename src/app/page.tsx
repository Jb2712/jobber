import Link from 'next/link';
import { Wordmark } from '@/components/brand/Wordmark';
import { HomeArena } from '@/components/arena/HomeArena';
import { Countdown } from '@/components/site/Countdown';
import { Icon } from '@/components/ui/PixelIcon';
import { getDb } from '@/server/db/client';
import { currentPlayer } from '@/server/request';
import { ensureDailyShow } from '@/server/services/schedule';
import { findPlayForShow } from '@/server/services/plays';
import { dateStr } from '@/server/services/content';
import { BRAND, MILESTONES, MAX_SCORE, milestoneFor } from '@/game/config';
import { todayKey, formatShowDate, padShowNumber } from '@/game/time';

export const dynamic = 'force-dynamic';

export default async function Home() {
  const db = await getDb();
  const show = await ensureDailyShow(db, todayKey());
  const player = await currentPlayer(db);
  const play = show && player ? await findPlayForShow(db, player.id, show.id) : null;
  const done = play?.status === 'complete';
  const reached = done ? milestoneFor(play.score) : MILESTONES[0];

  return (
    <div className="mx-auto max-w-5xl px-4 pt-6">
      <section className="grid items-center gap-6 md:grid-cols-[1fr_1.1fr]">
        <div>
          <h1 className="sr-only">{BRAND.name}: daily pro wrestling trivia</h1>
          <Wordmark className="w-full max-w-md" tagline />
          {show && (
            <div className="mt-5 inline-flex items-stretch border-2 border-black" style={{ boxShadow: 'var(--shadow-print)' }}>
              <span className="poster bg-red px-3 py-2 text-3xl text-cream">#{padShowNumber(show.number!)}</span>
              <span className="bg-cream px-3 py-1.5 text-ink">
                <span className="block font-display text-sm font-bold uppercase tracking-widest text-red">{show.title ?? "Today's Show"}</span>
                <span className="block font-display text-lg font-bold uppercase">{formatShowDate(dateStr(show.show_date)!)}</span>
              </span>
            </div>
          )}
          <p className="mt-5 max-w-md text-lg text-cream-dim">{BRAND.shortPitch}. Start in a warehouse gym; score your way to the stadium.</p>
          <div className="mt-6 flex flex-wrap gap-3">
            {!show ? (
              <p className="slab p-4 text-cream-dim">Tonight&apos;s card is still being booked. Check back shortly.</p>
            ) : done ? (
              <Link href="/play" className="btn btn-gold btn-xl">
                <Icon name="trophy" size={20} /> Your result: {play.score}
              </Link>
            ) : (
              <Link href="/play" className="btn btn-primary btn-xl">
                <Icon name="play" size={20} /> {play ? 'Resume the show' : "Play Today's Show"}
              </Link>
            )}
            <Link href="/tape-library" className="btn btn-ghost">
              <Icon name="tape" size={16} /> Tape Library
            </Link>
          </div>
          <p className="mt-4 text-sm text-cream-dim">
            Next show in <Countdown className="text-cream" />
          </p>
        </div>
        <div className="slab aspect-[16/10] overflow-hidden bg-black">
          <HomeArena arena={reached.key} label={`${reached.venue}, ${reached.flavour}`} belt={done && play.score >= 600} />
        </div>
      </section>

      <section className="mt-14" aria-labelledby="road">
        <p className="kicker">The road to the main event</p>
        <h2 id="road" className="poster mb-5 text-4xl">Five stops. One show.</h2>
        <ol className="grid gap-3 sm:grid-cols-5">
          {MILESTONES.map((m, i) => (
            <li key={m.key} className={`slab p-3 ${done && play.score >= m.threshold ? 'border-gold' : ''}`}>
              <span className="pixel-label text-gold">{m.threshold}+</span>
              <span className="poster mt-1 block text-2xl">{m.venue}</span>
              <span className="mt-1 block font-display text-sm font-bold uppercase tracking-wide text-red-hot">{m.rank}</span>
              <span className="mt-1 block text-sm text-cream-dim">{m.flavour}</span>
              <span className="sr-only">Stage {i + 1} of 5</span>
            </li>
          ))}
        </ol>
        <p className="mt-3 text-sm text-muted">Seven Hall of Famer answers make a perfect {MAX_SCORE}.</p>
      </section>

      <section className="mt-14 grid gap-4 sm:grid-cols-3" aria-label="How it works">
        {[
          ['Name any answer', 'Each question has many correct answers. Name one before the 25-second count. Wrong guesses are free; keep swinging.'],
          ['Rarer gets the push', 'Obvious picks earn Jobber points. Deep cuts earn up to 100 as a Hall of Famer.'],
          ['Climb the card', 'Your score moves you from the warehouse gym to the stadium. Same seven questions for everyone, every day.'],
        ].map(([h, p]) => (
          <div key={h} className="border-l-4 border-red pl-4">
            <h3 className="poster mb-1 text-2xl">{h}</h3>
            <p className="text-cream-dim">{p}</p>
          </div>
        ))}
      </section>
    </div>
  );
}
