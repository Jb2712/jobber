'use client';
import { useEffect, useRef } from 'react';
import { ArenaScene, type SceneState } from '@/art/scene';
import { browserFactory, type Ctx } from '@/art/pixel';

export type Burst = { kind: 'confetti' | 'fireworks' | 'pyro' | 'flashes'; id: number; intensity?: number } | null;

/** Pixel arena renderer. Picks an integer scale so a logical pixel stays chunky at any width. */
export function ArenaCanvas({ state, burst, className, label }: { state: SceneState; burst?: Burst; className?: string; label: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<ArenaScene | null>(null);
  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  });

  useEffect(() => {
    if (burst && sceneRef.current && !stateRef.current.reduced) sceneRef.current.burst(burst.kind, burst.intensity ?? 1);
  }, [burst]);

  useEffect(() => {
    const canvas = ref.current!;
    const scene = (sceneRef.current = new ArenaScene(browserFactory()));
    let raf = 0;
    let visible = true;
    let w = 0;
    let h = 0;
    const resize = () => {
      const r = canvas.getBoundingClientRect();
      const scale = Math.max(2, Math.round(r.width / 260));
      w = Math.max(120, Math.ceil(r.width / scale));
      h = Math.max(80, Math.ceil(r.height / scale));
      canvas.width = w;
      canvas.height = h;
    };
    resize();
    const ctx = canvas.getContext('2d') as unknown as Ctx;
    const frame = (t: number) => {
      ctx.imageSmoothingEnabled = false;
      scene.draw(ctx, w, h, stateRef.current, t);
      if (visible && (!stateRef.current.reduced || scene.busy)) raf = requestAnimationFrame(frame);
    };
    const ro = new ResizeObserver(() => {
      resize();
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(frame);
    });
    ro.observe(canvas);
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      cancelAnimationFrame(raf);
      if (visible) raf = requestAnimationFrame(frame);
    });
    io.observe(canvas);
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
    };
  }, []);

  // redraw once on state change when animation is paused (reduced motion)
  useEffect(() => {
    if (!state.reduced) return;
    const c = ref.current;
    if (c && sceneRef.current) sceneRef.current.draw(c.getContext('2d') as unknown as Ctx, c.width, c.height, state, performance.now());
  }, [state]);

  return <canvas ref={ref} className={`pixel block h-full w-full ${className ?? ''}`} role="img" aria-label={label} />;
}
