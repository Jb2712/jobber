/**
 * Browser bundle for ad renders: the game's own arena renderer, unchanged, drawn as a still frame.
 * Bundled by scripts/ads/build.ts with the pixel-font text swapped out (see the shim there), so the
 * painted signs on the set carry no words of their own: the ad's copy is the only text on the image.
 */
import { ArenaScene, type SceneState } from '../../src/art/scene';
import { browserFactory, type Ctx } from '../../src/art/pixel';

function drawArena(canvas: HTMLCanvasElement, scale: number, opts: Partial<SceneState>) {
  const w = Math.round(canvas.clientWidth / scale);
  const h = Math.round(canvas.clientHeight / scale);
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d') as unknown as Ctx;
  ctx.imageSmoothingEnabled = false;
  const scene = new ArenaScene(browserFactory());
  const state: SceneState = { arena: 'gym', crowd: 0.5, hype: 0.15, pose: 'idle', outfit: 0, belt: false, reduced: true, ...opts };
  scene.draw(ctx, w, h, state, 0);
}

(window as unknown as { JobberAd: unknown }).JobberAd = { drawArena };
