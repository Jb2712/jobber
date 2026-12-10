import { getDb } from '@/server/db/client';
import { getChallenge } from '@/server/services/challenges';
import { ogImage, OG_SIZE } from '@/server/og';
import { BRAND, milestoneFor } from '@/game/config';
import { padShowNumber } from '@/game/time';

export const alt = `A ${BRAND.name} challenge: beat my score`;
export const size = OG_SIZE;
export const contentType = 'image/png';

/** Score, venue and show number only: never the answers. */
export default async function Image({ params }: { params: Promise<{ code: string }> }) {
  const c = await getChallenge(await getDb(), (await params).code);
  if (!c) return ogImage({ label: 'CHALLENGE', eyebrow: 'DAILY WRESTLING TRIVIA', sub: '7 questions · 25 seconds each', invite: 'Ring the bell' });
  return ogImage({
    label: `SHOW #${padShowNumber(c.showNumber)}`,
    eyebrow: 'I SCORED',
    score: c.score,
    sub: `at ${milestoneFor(c.score).venue}`,
    invite: 'Think you can beat me?',
  });
}
