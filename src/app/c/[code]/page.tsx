import type { Metadata } from 'next';
import { cache } from 'react';
import { notFound } from 'next/navigation';
import { GameClient } from '@/components/game/GameClient';
import { getDb } from '@/server/db/client';
import { currentPlayer } from '@/server/request';
import { getChallenge } from '@/server/services/challenges';
import { BRAND, MAX_SCORE, QUESTIONS_PER_SHOW } from '@/game/config';
import { challengeText } from '@/game/share';
import { padShowNumber } from '@/game/time';

type Props = { params: Promise<{ code: string }> };

/** One lookup per request, shared by the metadata and the page. Read from the persisted play, never the URL. */
const load = cache(async (code: string) => getChallenge(await getDb(), code));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const c = await load((await params).code);
  if (!c) return { title: 'Challenge not found', robots: { index: false, follow: false } };
  const title = `Can you beat ${c.score}/${MAX_SCORE}? · ${BRAND.name} #${padShowNumber(c.showNumber)}`;
  const description = `${challengeText(c.score, c.showNumber)} Same ${QUESTIONS_PER_SHOW} wrestling questions, 25 seconds each.`;
  return {
    title: { absolute: title },
    description,
    robots: { index: false, follow: false },
    openGraph: { title, description, type: 'website', siteName: BRAND.name, url: `/c/${c.code}` },
    twitter: { card: 'summary_large_image', title, description },
  };
}

export default async function ChallengePage({ params }: Props) {
  const c = await load((await params).code);
  if (!c) notFound();
  const me = await currentPlayer();
  return (
    <GameClient
      mode="archive"
      number={c.showNumber}
      challenge={{ code: c.code, showNumber: c.showNumber, showDate: c.showDate, score: c.score, venue: c.venue, own: me?.id === c.playerId }}
    />
  );
}
