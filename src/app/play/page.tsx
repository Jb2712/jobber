import type { Metadata } from 'next';
import { GameClient } from '@/components/game/GameClient';

export const metadata: Metadata = { title: "Today's Show", robots: { index: false } };

export default function PlayPage() {
  return <GameClient mode="daily" />;
}
