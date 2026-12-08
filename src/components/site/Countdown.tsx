'use client';
import { useEffect, useState } from 'react';
import { nextResetAt } from '@/game/time';

function fmt(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(Math.floor(s / 3600))}:${p(Math.floor((s % 3600) / 60))}:${p(s % 60)}`;
}

/** Time until the next show (06:00 GMT). */
export function Countdown({ className }: { className?: string }) {
  const [left, setLeft] = useState<string | null>(null);
  useEffect(() => {
    const tick = () => {
      const now = new Date();
      setLeft(fmt(nextResetAt(now).getTime() - now.getTime()));
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);
  return (
    <span className={`font-pixel tabular-nums ${className ?? ''}`} suppressHydrationWarning>
      {left ?? '--:--:--'}
    </span>
  );
}
