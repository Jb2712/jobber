import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { GameClient } from '@/components/game/GameClient';
import { todayKey, showNumberForDate, FIRST_SHOW_NUMBER } from '@/game/time';

export async function generateMetadata({ params }: { params: Promise<{ number: string }> }): Promise<Metadata> {
  const { number } = await params;
  return { title: `Show #${number}`, description: `Replay JOBBER show #${number} from the Tape Library.` };
}

export default async function ArchiveShow({ params }: { params: Promise<{ number: string }> }) {
  const n = Number((await params).number);
  if (!Number.isInteger(n) || n < FIRST_SHOW_NUMBER || n >= showNumberForDate(todayKey())) notFound();
  return <GameClient mode="archive" number={n} />;
}
