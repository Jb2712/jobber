'use client';
import { useEffect, useState } from 'react';
import { ArenaCanvas } from './ArenaCanvas';
import { MILESTONES, type ArenaKey } from '@/game/config';

export function HomeArena({ arena, label, belt }: { arena: ArenaKey; label: string; belt: boolean }) {
  const [reduced, setReduced] = useState(false);
  useEffect(() => setReduced(window.matchMedia('(prefers-reduced-motion: reduce)').matches), []);
  const i = MILESTONES.findIndex((m) => m.key === arena);
  return <ArenaCanvas label={label} state={{ arena, crowd: MILESTONES[i].crowd[1], hype: 0.3, pose: belt ? 'celebrate' : 'idle', outfit: i, belt, reduced }} />;
}
