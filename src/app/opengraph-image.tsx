import { ogImage, OG_SIZE } from '@/server/og';
import { BRAND } from '@/game/config';

export const alt = `${BRAND.name}: daily pro wrestling trivia`;
export const size = OG_SIZE;
export const contentType = 'image/png';

export default function Image() {
  return ogImage({ label: 'DAILY SHOW', eyebrow: 'DAILY PRO WRESTLING TRIVIA', sub: '7 questions · 25 seconds each', invite: BRAND.slogan });
}
