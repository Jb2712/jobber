'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useReducedMotion } from '@/lib/useReducedMotion';
import Link from 'next/link';
import { ArenaCanvas, type Burst } from '@/components/arena/ArenaCanvas';
import { Belt, Icon, TierChip, TierIcon } from '@/components/ui/PixelIcon';
import { shareText, drawShareCard, challengeText, headToHead, type ShareInput } from '@/game/share';
import { Countdown } from '@/components/site/Countdown';
import { api, ApiError } from '@/lib/api';
import { sfx } from '@/lib/sound';
import { attribution } from '@/lib/attribution';
import { copyText, shareChallenge } from '@/lib/challenge';
import { BRAND, DEADLINE_GRACE_MS, MILESTONES, MAX_SCORE, QUESTIONS_PER_SHOW, TIER_BY_KEY, milestoneFor, milestoneIndex, stageProgress, type TierKey } from '@/game/config';
import { padShowNumber, formatShowDate } from '@/game/time';
import type { PlayStateDTO, ResultsDTO, SubmitResult } from '@/server/services/plays';

type Mode = 'daily' | 'archive' | 'practice';
type Outcome = { position: number; kind: 'correct' | 'skipped' | 'timeout'; tier: TierKey; points: number; answer?: string; promoted?: string } | null;

const REASONS: Record<string, string> = {
  'not-on-list': 'Not on the list',
  ambiguous: 'Be more specific',
  unknown: 'Not on the list',
  empty: 'Type an answer first',
  duplicate: 'Already tried that',
  'already-correct': 'Already answered',
};


const nextPending = (s: PlayStateDTO) => s.questions.find((q) => q.status === 'pending')?.position ?? s.position;
const rid = () => Math.random().toString(36).slice(2, 12) + Date.now().toString(36);

/** A friend's "Beat my score" challenge, read on the server from their completed play. */
export interface ChallengeProps {
  code: string;
  showNumber: number;
  showDate: string;
  score: number;
  venue: string;
  /** The visitor opened their own link. */
  own: boolean;
}

export function GameClient({ mode, number, challenge }: { mode: Mode; number?: number; challenge?: ChallengeProps }) {
  const [state, setState] = useState<PlayStateDTO | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<Outcome>(null);
  const [results, setResults] = useState<ResultsDTO | null>(null);
  const [burst, setBurst] = useState<Burst>(null);
  const [hype, setHype] = useState(0.15);
  const [offset, setOffset] = useState(0);
  const reduced = useReducedMotion();
  const challengeCode = challenge?.code;

  const accept = useCallback((s: PlayStateDTO) => {
    setOffset(new Date(s.serverNow).getTime() - Date.now());
    setState(s);
  }, []);

  useEffect(() => {
    api<PlayStateDTO>('/api/play/start', { body: { mode, number, challenge: challengeCode, src: attribution() } })
      .then(accept)
      .catch((e: ApiError) => setError(e.message));
  }, [mode, number, challengeCode, accept]);

  useEffect(() => {
    if (state?.status === 'complete' && !results && !outcome)
      api<ResultsDTO>(`/api/play/${state.playId}/results`).then(setResults).catch((e: ApiError) => setError(e.message));
  }, [state, results, outcome]);

  // hype decays back down
  useEffect(() => {
    if (hype <= 0.2) return;
    const id = setTimeout(() => setHype((h) => Math.max(0.15, h - 0.1)), 400);
    return () => clearTimeout(id);
  }, [hype]);

  const score = state?.score ?? 0;
  const ms = milestoneFor(score);
  const scene = useMemo(() => {
    const p = stageProgress(score);
    const pose = outcome ? (outcome.kind !== 'correct' ? 'slump' : outcome.points >= 65 ? 'celebrate' : 'flex') : state?.status === 'complete' ? (score >= 450 ? 'celebrate' : 'taunt') : 'idle';
    return {
      arena: ms.key,
      crowd: ms.crowd[0] + (ms.crowd[1] - ms.crowd[0]) * p,
      hype,
      pose,
      outfit: milestoneIndex(score),
      belt: score >= MILESTONES[4].threshold,
      reduced,
    } as const;
  }, [score, ms, hype, outcome, state?.status, reduced]);

  const resolve = useCallback(
    (before: number, s: PlayStateDTO, position: number, kind: 'correct' | 'skipped' | 'timeout', extra?: { tier?: TierKey; points?: number; answer?: string }) => {
      const promotedIdx = milestoneIndex(s.score) > milestoneIndex(before) ? MILESTONES[milestoneIndex(s.score)] : null;
      const tier = extra?.tier ?? 'botch';
      const points = extra?.points ?? 0;
      setOutcome({ position, kind, tier, points, answer: extra?.answer, promoted: promotedIdx ? `${promotedIdx.venue}` : undefined });
      if (kind === 'correct') {
        sfx.correct(points);
        setHype(Math.min(1, 0.4 + points / 120));
        setBurst({ kind: points >= 85 ? 'fireworks' : points >= 45 ? 'confetti' : 'flashes', id: Date.now(), intensity: points / 100 });
      } else if (kind === 'timeout') sfx.timeout();
      if (promotedIdx) {
        setTimeout(() => {
          sfx.promote();
          setBurst({ kind: 'pyro', id: Date.now() + 1 });
        }, 500);
      }
      accept(s);
    },
    [accept],
  );

  if (error)
    return (
      <div className="slab mx-auto mt-10 max-w-md p-6 text-center">
        <p className="poster mb-2 text-3xl">Botched spot</p>
        <p className="mb-5 text-cream-dim">{error}</p>
        <Link href="/" className="btn btn-primary">
          Back to the show
        </Link>
      </div>
    );
  if (!state) return <p className="mt-16 text-center font-pixel text-sm text-cream-dim">Setting up the ring…</p>;

  const cur = state.current && state.current.status === 'active' ? state.current : null;
  const showLabel = state.show.number != null ? `${BRAND.name} #${padShowNumber(state.show.number)}` : 'Dark Match';
  const vs = challenge && !challenge.own ? challenge : null;
  const waiting = !results && !outcome && !cur && state.status !== 'complete';
  const start = async () => {
    try {
      accept(await api<PlayStateDTO>(`/api/play/${state.playId}/reveal`, { body: { position: nextPending(state) } }));
      sfx.bell();
    } catch (e) {
      setError((e as ApiError).message);
    }
  };

  return (
    <div className="mx-auto max-w-3xl px-3 pb-10">
      {vs && waiting && <ChallengeIntro challenge={vs} state={state} onStart={start} />}
      <Scoreboard state={state} label={showLabel} target={vs?.score} />
      <div className="relative -mx-3 aspect-[16/8] border-y-2 border-black bg-black sm:mx-0 sm:border-2">
        <ArenaCanvas state={scene} burst={burst} label={`${ms.venue}: your wrestler is ${ms.rank.toLowerCase()} with ${score} points`} />
        <div className="absolute top-2 left-2 bg-ink/85 px-2 py-1 font-pixel text-[0.625rem] uppercase text-gold">{ms.venue}</div>
      </div>
      <MilestoneMeter score={score} />

      {results ? (
        <Results results={results} vs={vs} ownLink={!!challenge?.own} />
      ) : outcome ? (
        <OutcomePanel
          outcome={outcome}
          last={state.status === 'complete'}
          onNext={async () => {
            setOutcome(null);
            if (state.status === 'complete') return;
            try {
              accept(await api<PlayStateDTO>(`/api/play/${state.playId}/reveal`, { body: { position: nextPending(state) } }));
              sfx.bell();
            } catch (e) {
              setError((e as ApiError).message);
            }
          }}
        />
      ) : cur ? (
        <QuestionPanel
          key={cur.position}
          state={state}
          offset={offset}
          onSubmit={async (answer) => {
            const before = state.score;
            const r = await api<SubmitResult>(`/api/play/${state.playId}/answer`, { body: { position: cur.position, answer, clientId: rid() } });
            if (r.result === 'correct') resolve(before, r.state, cur.position, 'correct', { tier: r.tier, points: r.points, answer: r.answer });
            else if (r.result === 'late' || r.result === 'not-active') resolve(before, r.state, cur.position, 'timeout');
            else {
              sfx.wrong();
              accept(r.state);
            }
            return r;
          }}
          onSkip={async () => {
            const s = await api<PlayStateDTO>(`/api/play/${state.playId}/skip`, { body: { position: cur.position } });
            resolve(state.score, s, cur.position, 'skipped');
          }}
          onExpire={async () => {
            const s = await api<PlayStateDTO>(`/api/play/${state.playId}/state`);
            const q = s.questions.find((x) => x.position === cur.position);
            if (!q || q.status === 'active' || q.status === 'pending') return false;
            // An answer sent just before the buzzer may have landed first.
            if (q.status === 'correct') resolve(state.score, s, cur.position, 'correct', { tier: q.tier, points: q.points, answer: q.answer ?? undefined });
            else resolve(state.score, s, cur.position, q.status === 'skipped' ? 'skipped' : 'timeout');
            return true;
          }}
        />
      ) : state.status === 'complete' ? (
        <p className="mt-8 text-center font-pixel text-sm text-cream-dim">Tallying the scorecards…</p>
      ) : vs ? null : (
        <Intro state={state} onStart={start} />
      )}
    </div>
  );
}

function Scoreboard({ state, label, target }: { state: PlayStateDTO; label: string; target?: number }) {
  return (
    <div className="flex items-center justify-between gap-3 pt-5 pb-3">
      <div>
        <p className="kicker">{label}</p>
        {state.show.title && <p className="font-display text-sm uppercase tracking-wider text-cream-dim">{state.show.title}</p>}
        {target !== undefined && <p className="pixel-label mt-0.5 text-gold">Beat {target}</p>}
      </div>
      <ol className="flex gap-1" aria-label="Match card">
        {state.questions.map((q) => {
          const t = q.status === 'correct' && q.tier ? TIER_BY_KEY[q.tier] : null;
          const done = q.status === 'correct' || q.status === 'skipped' || q.status === 'timeout';
          return (
            <li
              key={q.position}
              className={`size-4 border-2 border-black sm:size-5 ${q.position === state.current?.position && !done ? 'bg-cream' : ''}`}
              style={{ background: t ? t.color : done ? '#4A4F60' : undefined }}
              aria-label={`Question ${q.position + 1}: ${t ? t.name : done ? 'no points' : q.position === state.current?.position ? 'current' : 'to come'}`}
            />
          );
        })}
      </ol>
      <p className="text-right" aria-live="polite">
        <span className="poster block text-3xl tabular-nums text-gold">{state.score}</span>
        <span className="pixel-label text-cream-dim">/ {MAX_SCORE}</span>
      </p>
    </div>
  );
}

function MilestoneMeter({ score }: { score: number }) {
  return (
    <div className="mt-2 mb-5" aria-label={`Arena progress: ${score} of ${MAX_SCORE}`}>
      <div className="relative h-3 border-2 border-black bg-ink-3">
        <div className="h-full bg-red transition-[width] duration-700" style={{ width: `${(score / MAX_SCORE) * 100}%` }} />
        {MILESTONES.slice(1).map((m) => (
          <span key={m.key} className="absolute top-[-2px] h-3 w-[2px] bg-black" style={{ left: `${(m.threshold / MAX_SCORE) * 100}%` }} />
        ))}
      </div>
      <div className="relative mt-1 h-4">
        {MILESTONES.map((m) => (
          <span
            key={m.key}
            className={`absolute -translate-x-1/2 font-pixel text-[0.5625rem] uppercase first:translate-x-0 ${score >= m.threshold ? 'text-gold' : 'text-muted'}`}
            style={{ left: `${(m.threshold / MAX_SCORE) * 100}%` }}
          >
            {m.threshold}
          </span>
        ))}
      </div>
    </div>
  );
}

function Intro({ state, onStart }: { state: PlayStateDTO; onStart: () => void }) {
  const [busy, setBusy] = useState(false);
  const resumed = nextPending(state) > 0;
  return (
    <div className="slab p-5 text-center sm:p-8">
      <p className="poster mb-2 text-4xl sm:text-5xl">{resumed ? 'Back through the curtain' : 'Everyone starts as a jobber'}</p>
      <p className="mx-auto mb-6 max-w-md text-cream-dim">
        {resumed
          ? `Match ${nextPending(state) + 1} of ${state.total} is next. The clock starts when the bell rings.`
          : `${state.total} questions. 25 seconds each. Name any correct answer, and the rarer it is, the bigger the push.`}
      </p>
      <button
        className="btn btn-primary btn-xl"
        disabled={busy}
        onClick={() => {
          setBusy(true);
          onStart();
        }}
      >
        <Icon name="play" size={20} /> Ring the bell
      </button>
    </div>
  );
}

/** The challenge landing: what to beat, on which card, and one button. Shown above the arena so it fits a phone screen. */
function ChallengeIntro({ challenge: c, state, onStart }: { challenge: ChallengeProps; state: PlayStateDTO; onStart: () => void }) {
  const [busy, setBusy] = useState(false);
  const next = nextPending(state);
  const replay = state.mode !== 'daily';
  return (
    <section className="slab mt-5 overflow-hidden text-center" aria-labelledby="ch-h">
      <p className="kicker halftone-red bg-red px-4 py-2 text-cream">
        {BRAND.name} #{padShowNumber(c.showNumber)} · You&rsquo;ve been challenged
      </p>
      <div className="px-4 pt-4 pb-5">
        <h1 id="ch-h">
          <span className="pixel-label block text-cream-dim">Your mate scored</span>
          <span className="poster block text-6xl tabular-nums text-gold">
            {c.score}
            <span className="text-3xl text-cream-dim"> / {MAX_SCORE}</span>
          </span>
          <span className="block font-display text-lg font-bold uppercase tracking-wider text-cream">at {c.venue}</span>
        </h1>
        <p className="mx-auto mt-3 mb-4 max-w-md text-cream-dim">
          {next > 0
            ? `You're mid-show: match ${next + 1} of ${state.total} is next. The clock starts when the bell rings.`
            : `Same ${state.total} wrestling questions, 25 seconds each. Rarer answers score more.`}
        </p>
        <button
          className="btn btn-primary btn-xl"
          disabled={busy}
          onClick={() => {
            setBusy(true);
            onStart();
          }}
        >
          <Icon name="play" size={20} /> Ring the bell
        </button>
        {replay && (
          <p className="mt-4 text-xs text-muted">
            Show #{padShowNumber(c.showNumber)} aired {formatShowDate(c.showDate, { weekday: 'short', day: 'numeric', month: 'short' })}. It&rsquo;s a replay, so today&rsquo;s show and your streak aren&rsquo;t touched.
          </p>
        )}
      </div>
    </section>
  );
}

function QuestionPanel({
  state,
  offset,
  onSubmit,
  onSkip,
  onExpire,
}: {
  state: PlayStateDTO;
  offset: number;
  onSubmit: (a: string) => Promise<SubmitResult>;
  onSkip: () => Promise<void>;
  /** Asks the server whether the question has closed; true once it is resolved. */
  onExpire: () => Promise<boolean>;
}) {
  const cur = state.current!;
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  /** "Did you mean …?" names for the last rejected answer. */
  const [hints, setHints] = useState<string[]>([]);
  const [shake, setShake] = useState(0);
  const [now, setNow] = useState(() => Date.now() + offset);
  const inputRef = useRef<HTMLInputElement>(null);
  const expired = useRef(false);
  const alive = useRef(true);
  const [stuck, setStuck] = useState(false);
  const start = new Date(cur.clockStartsAt).getTime();
  const end = new Date(cur.deadlineAt).getTime();
  const total = end - start;
  const left = Math.max(0, end - now);
  const pre = now < start;
  const secs = Math.ceil(left / 1000);
  const urgent = !pre && secs <= 5;
  const lastSec = useRef(99);

  useEffect(() => {
    inputRef.current?.focus();
    const id = setInterval(() => setNow(Date.now() + offset), 100);
    return () => clearInterval(id);
  }, [offset]);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  /** Keep asking until the server closes the question; offer a button if it never answers. */
  const settle = useCallback(async () => {
    setStuck(false);
    for (let i = 0; alive.current && i < 10; i++) {
      if (await onExpire().catch(() => false)) return;
      await new Promise((r) => setTimeout(r, 1000));
    }
    if (alive.current) setStuck(true);
  }, [onExpire]);

  useEffect(() => {
    if (secs !== lastSec.current) {
      lastSec.current = secs;
      if (urgent && secs > 0) sfx.tick(secs);
    }
    if (left <= 0 && !expired.current) {
      expired.current = true;
      // The server still accepts an answer sent up to DEADLINE_GRACE_MS after the buzzer,
      // so ask once that has passed (settle keeps asking if the clocks disagree).
      setTimeout(() => void settle(), DEADLINE_GRACE_MS + 400);
    }
  }, [secs, urgent, left, settle]);

  const send = async (answer: string) => {
    const a = answer.trim();
    if (!a || busy) return;
    setBusy(true);
    setHints([]);
    try {
      const r = await onSubmit(a);
      if (r.result === 'incorrect') {
        setValue('');
        setShake((s) => s + 1);
        setHints(r.didYouMean ?? []);
      }
    } catch {
      /* network error: keep the text so they can retry */
    } finally {
      setBusy(false);
      inputRef.current?.focus();
    }
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    void send(value);
  };

  return (
    <section aria-labelledby="q-text" className="animate-rise">
      <div className="slab-cream relative p-4 sm:p-6">
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="kicker text-red">
            Match {cur.position + 1} of {state.total}
          </span>
          <span className="font-display text-sm font-bold uppercase tracking-wider text-[#6f675b]">{cur.category.replace(/-/g, ' ')}</span>
        </div>
        <h2 id="q-text" className="mb-2 font-display text-[1.75rem] leading-[1.05] font-bold sm:text-4xl">
          {cur.text}
        </h2>
        <p className="text-sm text-[#5a5348]">{cur.scope}</p>
      </div>

      <div className="mt-4" role="timer" aria-label={pre ? 'Get ready' : `${secs} seconds left`}>
        <div className="flex items-center justify-between font-pixel text-xs uppercase">
          <span className={urgent ? 'animate-urgent text-red-hot' : 'text-cream-dim'}>{pre ? 'Bell in…' : urgent ? 'Ref is counting!' : 'Time'}</span>
          <span className={`tabular-nums ${urgent ? 'text-red-hot' : 'text-cream'}`}>{pre ? Math.ceil((start - now) / 1000) : secs}s</span>
        </div>
        <div className="mt-1 h-3 border-2 border-black bg-ink-3">
          <div className={`h-full ${urgent ? 'bg-red-hot' : 'bg-gold'}`} style={{ width: `${pre ? 100 : (left / total) * 100}%` }} />
        </div>
        <p className="sr-only" aria-live="assertive">
          {secs === 10 || secs === 5 ? `${secs} seconds left` : ''}
        </p>
      </div>

      <form onSubmit={submit} className="mt-4 flex gap-2" key={shake} style={shake ? { animation: 'pop 200ms' } : undefined}>
        <label htmlFor="answer" className="sr-only">
          Your answer
        </label>
        <input
          id="answer"
          ref={inputRef}
          className="field min-w-0 flex-1 text-lg"
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            if (hints.length) setHints([]);
          }}
          maxLength={60}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          enterKeyHint="send"
          placeholder="Type an answer"
          disabled={left <= 0}
        />
        <button className="btn btn-primary" disabled={busy || !value.trim() || left <= 0}>
          Lock in
        </button>
      </form>

      {hints.length > 0 && left > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-2" aria-live="polite">
          <span className="font-display text-lg font-bold uppercase tracking-wide text-gold">Did you mean</span>
          {hints.map((h, i) => (
            <span key={h} className="flex items-center gap-2">
              {i > 0 && <span className="text-sm text-cream-dim">or</span>}
              <button type="button" className="btn btn-gold btn-sm" onClick={() => void send(h)} disabled={busy}>
                {h}
              </button>
            </span>
          ))}
          <span className="font-display text-lg font-bold text-gold">?</span>
        </div>
      )}

      <div className="mt-3 flex items-start justify-between gap-3">
        <ul className="flex flex-wrap gap-1.5" aria-label="Rejected answers" aria-live="polite">
          {cur.attempts
            .filter((a) => a.result !== 'correct')
            .map((a, i) => (
              <li key={i} className="border-2 border-black bg-ink-3 px-2 py-0.5 text-sm text-cream-dim">
                <s>{a.text}</s> <span className="text-xs text-muted">· {REASONS[a.reason ?? ''] ?? 'Not on the list'}</span>
              </li>
            ))}
        </ul>
        <button className="btn btn-ghost btn-sm shrink-0" onClick={() => void onSkip()} disabled={left <= 0}>
          <Icon name="skip" size={14} /> Skip
        </button>
      </div>
      {stuck && (
        <div className="mt-4 text-center" role="alert">
          <p className="mb-2 text-sm text-cream-dim">Couldn&apos;t reach the ref. Check your connection.</p>
          <button className="btn btn-primary" onClick={() => void settle()}>
            Try again
          </button>
        </div>
      )}
    </section>
  );
}

function OutcomePanel({ outcome, last, onNext }: { outcome: NonNullable<Outcome>; last: boolean; onNext: () => void }) {
  const t = TIER_BY_KEY[outcome.tier];
  const btn = useRef<HTMLButtonElement>(null);
  useEffect(() => btn.current?.focus(), []);
  return (
    <section className="slab p-5 text-center sm:p-7" aria-live="polite">
      {outcome.kind === 'correct' ? (
        <>
          <p className="kicker mb-1">{t.pick}</p>
          <p className="poster animate-slam mb-2 text-5xl text-cream sm:text-6xl">{outcome.answer}</p>
          <p className="mb-2 flex justify-center">
            <TierChip tier={outcome.tier} points={outcome.points} />
          </p>
          <p className="mb-5 text-sm text-cream-dim">Points reflect how rarely players name an answer, not how great the wrestler is.</p>
        </>
      ) : (
        <>
          <p className="poster animate-slam mb-1 text-5xl">{outcome.kind === 'timeout' ? '1, 2, 3!' : 'Skipped'}</p>
          <p className="mb-5 text-cream-dim">{outcome.kind === 'timeout' ? 'The ref counted to three. No points.' : 'No points. The answers are revealed after the show.'}</p>
        </>
      )}
      {outcome.promoted && (
        <p className="animate-pop mb-5 inline-block border-2 border-black bg-gold px-3 py-1 font-display text-lg font-bold uppercase text-ink">
          Promoted to {outcome.promoted}
        </p>
      )}
      <div>
        <button ref={btn} className="btn btn-primary btn-xl" onClick={onNext}>
          {last ? 'See the results' : 'Next match'} <Icon name="arrowRight" size={18} />
        </button>
      </div>
    </section>
  );
}

function shareInput(r: ResultsDTO): ShareInput {
  const number = r.show.number != null ? padShowNumber(r.show.number) : null;
  return {
    head: number ? `${BRAND.name} #${number}` : `${BRAND.name} Dark Match`,
    label: number ? `Show #${number}` : 'Dark Match',
    score: r.score,
    matches: r.questions.map((q) => ({ tier: q.status === 'correct' ? q.tier : 'botch', points: q.status === 'correct' ? q.points : 0 })),
    url: BRAND.url,
  };
}

function drawShareImage(input: ShareInput): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 1080;
  c.height = 1080;
  const css = getComputedStyle(document.body);
  drawShareCard(c.getContext('2d')!, input, {
    display: css.getPropertyValue('--font-barlow').trim() || 'sans-serif',
    pixel: css.getPropertyValue('--font-silkscreen').trim() || 'monospace',
  });
  return c;
}

/** One pixel tile per match: tier colour + tier icon + points (replaces the emoji grid). */
function ResultTiles({ input }: { input: ShareInput }) {
  return (
    <ol className="mx-auto mt-4 mb-1 flex max-w-[430px] justify-center gap-2" aria-label="Your card">
      {input.matches.map((mt, i) => {
        const t = TIER_BY_KEY[mt.tier];
        return (
          <li key={i} className="flex max-w-[54px] flex-1 flex-col items-center gap-1.5" aria-label={`Match ${i + 1}: ${t.pick}${mt.points ? `, ${mt.points} points` : ''}`}>
            <span className="grid aspect-square w-full place-items-center border-[3px] border-black shadow-[3px_3px_0_#000]" style={{ background: t.color, color: t.ink }}>
              <TierIcon tier={mt.tier} size={22} />
            </span>
            <span className="font-pixel text-[11px] text-cream-dim">{mt.points ? `+${mt.points}` : '-'}</span>
          </li>
        );
      })}
    </ol>
  );
}

/** "Challenge a mate": share sheet on phones, copy the link elsewhere. "Link copied" only after a real copy. */
function ChallengeButton({ playId, code, score, showNumber, label, xl = false }: { playId: string; code: string; score: number; showNumber: number; label: string; xl?: boolean }) {
  const [status, setStatus] = useState<'idle' | 'busy' | 'copied' | 'failed'>('idle');
  const [manual, setManual] = useState('');
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <div>
      <button
        className={`btn btn-primary ${xl ? 'btn-xl' : ''}`}
        disabled={status === 'busy'}
        onClick={async () => {
          clearTimeout(timer.current);
          setStatus('busy');
          const text = challengeText(score, showNumber);
          const r = await shareChallenge(playId, code, text);
          if (r.outcome === 'copied') {
            setStatus('copied');
            timer.current = setTimeout(() => setStatus('idle'), 4000);
          } else if (r.outcome === 'failed') {
            setManual(`${text} ${r.url}`);
            setStatus('failed');
          } else setStatus('idle'); // shared, or the sheet was closed: nothing to say
        }}
      >
        <Icon name="share" size={xl ? 20 : 16} /> {label}
      </button>
      <p role="status" className="mt-2 min-h-5 text-sm text-gold">
        {status === 'copied' && (
          <span className="inline-flex items-center gap-1.5">
            <Icon name="check" size={14} /> Link copied. Paste it in the group chat.
          </span>
        )}
      </p>
      {status === 'failed' && (
        <label className="mx-auto mt-1 block max-w-md text-left text-xs text-cream-dim">
          Copying is blocked here. Select the link and copy it yourself:
          <input readOnly value={manual} onFocus={(e) => e.currentTarget.select()} className="mt-1 w-full border-2 border-black bg-ink-3 px-2 py-1.5 text-sm text-cream" />
        </label>
      )}
    </div>
  );
}

function H2HSide({ who, score, winner }: { who: string; score: number; winner: boolean }) {
  return (
    <div className="min-w-0">
      <div className="mb-1 flex h-9 items-end justify-center">{winner && <Belt tier="world-champion" size={56} label="Winner" />}</div>
      <p className="pixel-label text-cream-dim">{who}</p>
      <p className={`poster text-5xl tabular-nums sm:text-6xl ${winner ? 'text-gold' : 'text-cream'}`}>{score}</p>
      <p className="font-display text-sm font-bold uppercase leading-tight tracking-wider text-cream-dim">{milestoneFor(score).venue}</p>
    </div>
  );
}

/** Both scores on the same card, the margin, and the way to pass it on. */
function HeadToHead({ r, vs }: { r: ResultsDTO; vs: ChallengeProps }) {
  const h = headToHead(r.score, vs.score);
  return (
    <div className="slab mb-5 overflow-hidden text-center" data-testid="head-to-head">
      <div className={`${h.kind === 'loss' ? 'bg-ink-3' : 'halftone-red bg-red'} px-4 py-4`}>
        <p className="kicker mb-1 text-cream">
          {BRAND.name} #{padShowNumber(vs.showNumber)} · Head to head
        </p>
        <p className="poster text-5xl text-cream sm:text-6xl">{h.headline}</p>
      </div>
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 px-3 pt-4 pb-5">
        <H2HSide who="You" score={r.score} winner={h.kind === 'win'} />
        <span className="poster text-3xl text-red-hot">vs</span>
        <H2HSide who="Your mate" score={vs.score} winner={h.kind === 'loss'} />
      </div>
      {r.challengeCode && r.show.number != null && (
        <div className="border-t-2 border-black px-4 pt-5 pb-3">
          <ChallengeButton playId={r.playId} code={r.challengeCode} score={r.score} showNumber={r.show.number} label="Challenge someone else" xl />
        </div>
      )}
    </div>
  );
}

function Results({ results: r, vs, ownLink }: { results: ResultsDTO; vs: ChallengeProps | null; ownLink: boolean }) {
  const m = milestoneFor(r.score);
  const [copied, setCopied] = useState(false);
  const [open, setOpen] = useState<number | null>(null);
  const perfect = r.score === MAX_SCORE;
  const input = shareInput(r);
  const text = shareText(input);
  const beltTier = perfect ? 'hall-of-famer' : (['jobber', 'undercard', 'midcarder', 'main-eventer', 'world-champion'] as const)[milestoneIndex(r.score)];
  const section = useRef<HTMLElement>(null);
  const actions = useRef<HTMLDivElement>(null);
  // On a phone the arena pushes the result below the fold: bring the score and the main button into view.
  const showVs = !!vs;
  useEffect(() => {
    const a = (showVs ? section.current?.querySelector('[data-testid="head-to-head"] button') : actions.current) as HTMLElement | null;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (a && a.getBoundingClientRect().bottom > window.innerHeight) section.current?.scrollIntoView({ block: 'start', behavior: still ? 'auto' : 'smooth' });
  }, [showVs]);

  return (
    <section ref={section} aria-labelledby="res-h" className="animate-rise scroll-mt-16">
      {ownLink && (
        <p className="slab mb-4 px-4 py-3 text-center text-sm text-cream-dim">
          This is your own challenge link. Send it to a mate: they&rsquo;ll get this same card and see who won.
        </p>
      )}
      {vs && <HeadToHead r={r} vs={vs} />}
      <div className="slab overflow-hidden text-center">
        <div className="halftone-red bg-red px-4 py-6">
          <p className="kicker mb-1 text-cream">{r.show.date ? formatShowDate(r.show.date) : 'Dark Match'}</p>
          <h2 id="res-h" className="poster text-5xl text-cream sm:text-6xl">
            {perfect ? 'Perfect Show' : m.rank}
          </h2>
        </div>
        <div className="px-4 py-6">
          <p className="poster text-6xl tabular-nums text-gold">
            {r.score}
            <span className="text-3xl text-cream-dim"> / {MAX_SCORE}</span>
          </p>
          <p className="font-display text-lg font-bold uppercase tracking-wider text-cream">{m.venue}</p>
          {r.comparison && r.comparison.percentile !== null && (
            <p className="mt-2 text-sm text-cream-dim">
              Better than {r.comparison.percentile}% of {r.comparison.players} players {r.mode === 'daily' ? 'today' : 'who played it on the day'} · average {r.comparison.average}
            </p>
          )}
          <div ref={actions} className="mt-5">
            {!vs && r.challengeCode && r.show.number != null && (
              <ChallengeButton playId={r.playId} code={r.challengeCode} score={r.score} showNumber={r.show.number} label="Challenge a mate" xl />
            )}
            <div className="mt-1 flex flex-wrap justify-center gap-2">
              <button
                className="btn btn-cream btn-sm"
                onClick={async () => {
                  if (!(await copyText(text))) return;
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2000);
                }}
              >
                <Icon name={copied ? 'check' : 'copy'} size={14} /> {copied ? 'Copied' : 'Copy result'}
              </button>
              <button
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  const a = document.createElement('a');
                  a.href = drawShareImage(input).toDataURL('image/png');
                  a.download = `jobber-${r.show.number ?? 'dark-match'}.png`;
                  a.click();
                }}
              >
                <Icon name="download" size={14} /> Image
              </button>
            </div>
          </div>
          <div className="mt-6 flex justify-center">
            <Belt tier={beltTier} size={200} label={`${perfect ? 'Hall of Famer' : m.rank} championship belt`} />
          </div>
          <ResultTiles input={input} />
          {r.mode === 'daily' && (
            <p className="mt-4 text-sm text-cream-dim">
              Next show in <Countdown className="text-cream" />
            </p>
          )}
        </div>
      </div>

      <h3 className="poster mt-8 mb-3 text-3xl">The card</h3>
      <ol className="space-y-3">
        {r.questions.map((q) => (
          <li key={q.position} className="slab">
            <button className="flex w-full items-start gap-3 p-4 text-left" aria-expanded={open === q.position} onClick={() => setOpen(open === q.position ? null : q.position)}>
              <span className="font-pixel text-xs text-muted">{q.position + 1}</span>
              <span className="min-w-0 flex-1">
                <span className="block font-display text-lg leading-tight font-bold">{q.text}</span>
                <span className="mt-1 block text-sm text-cream-dim">
                  {q.status === 'correct' ? <>You said <strong className="text-cream">{q.answer}</strong></> : q.status === 'skipped' ? 'Skipped' : 'Time ran out'}
                </span>
              </span>
              <TierChip tier={q.status === 'correct' ? q.tier : 'botch'} points={q.points} compact />
            </button>
            {open === q.position && (
              <div className="border-t-2 border-black px-4 pt-3 pb-4">
                <p className="mb-3 text-sm text-cream-dim">{q.explanation}</p>
                <p className="kicker mb-2">
                  All {q.answers.length} answers {q.measured ? `· ${q.sample} players` : '· rarity estimated'}
                </p>
                <ul className="grid gap-1 sm:grid-cols-2">
                  {q.answers.map((a) => (
                    <li key={a.name} className={`flex items-center justify-between gap-2 px-2 py-1 text-sm ${a.name === q.answer ? 'bg-ink-4 text-cream' : 'text-cream-dim'}`}>
                      <span>{a.name}</span>
                      <span className="flex items-center gap-2">
                        {a.share !== undefined && <span className="text-xs tabular-nums text-muted">{Math.round(a.share * 100)}%</span>}
                        <TierChip tier={a.tier} compact points={a.points} />
                      </span>
                    </li>
                  ))}
                </ul>
                {q.rejected.length > 0 && <Disputes playId={r.playId} position={q.position} rejected={q.rejected} />}
                <p className="mt-3 text-xs text-muted">
                  Sources:{' '}
                  {q.sources.map((s, i) => (
                    <a key={s.url} href={s.url} target="_blank" rel="noopener noreferrer" className="underline">
                      {s.title}
                      {i < q.sources.length - 1 ? ', ' : ''}
                    </a>
                  ))}
                </p>
              </div>
            )}
          </li>
        ))}
      </ol>
      <p className="mt-4 text-xs text-muted">
        Rarity tiers are editor estimates informed by public page-view data until enough players have answered; then measured answer shares are shown.
      </p>
      <div className="mt-6 flex flex-wrap gap-2">
        <Link href="/tape-library" className="btn btn-ghost">
          <Icon name="tape" size={16} /> Tape Library
        </Link>
        <Link href="/" className="btn btn-ghost">
          Home
        </Link>
      </div>
    </section>
  );
}

function Disputes({ playId, position, rejected }: { playId: string; position: number; rejected: string[] }) {
  const [sent, setSent] = useState<string[]>([]);
  return (
    <div className="mt-3">
      <p className="mb-1 text-xs text-muted">Think we got one wrong? Flag it for review:</p>
      <div className="flex flex-wrap gap-1.5">
        {rejected.map((t) => (
          <button
            key={t}
            className="inline-flex items-center gap-1 border-2 border-black bg-ink-3 px-2 py-1 text-xs text-cream-dim hover:text-cream disabled:opacity-60"
            disabled={sent.includes(t)}
            onClick={async () => {
              try {
                await api(`/api/play/${playId}/dispute`, { body: { position, text: t } });
                setSent((s) => [...s, t]);
              } catch {
                /* ignore */
              }
            }}
          >
            <Icon name="flag" size={10} /> {sent.includes(t) ? `"${t}" sent for review` : `"${t}"`}
          </button>
        ))}
      </div>
    </div>
  );
}

export { QUESTIONS_PER_SHOW };
