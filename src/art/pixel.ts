/**
 * Pixel-art primitives. Everything draws in integer "logical pixels" on a small
 * canvas that is scaled up with image-rendering: pixelated. Isomorphic: works with
 * browser canvases and @napi-rs/canvas in Node (for static PNG exports).
 */

export type Ctx = CanvasRenderingContext2D;

export interface Surface {
  canvas: { width: number; height: number };
  ctx: Ctx;
}

export type CanvasFactory = (w: number, h: number) => Surface;

export function rect(ctx: Ctx, x: number, y: number, w: number, h: number, color: string) {
  if (w <= 0 || h <= 0) return;
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

export function px(ctx: Ctx, x: number, y: number, color: string) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
}

/** Stamp a square brush along a Bresenham line: chunky limbs and ropes. */
export function line(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, color: string, thick = 1) {
  x0 = Math.round(x0);
  y0 = Math.round(y0);
  x1 = Math.round(x1);
  y1 = Math.round(y1);
  ctx.fillStyle = color;
  const dx = Math.abs(x1 - x0);
  const dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  const o = Math.floor((thick - 1) / 2);
  for (let guard = 0; guard < 2000; guard++) {
    ctx.fillRect(x0 - o, y0 - o, thick, thick);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x0 += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y0 += sy;
    }
  }
}

/** Ordered 2x2 dithering between two colours; `amount` 0..1 of colour b. */
export function dither(ctx: Ctx, x: number, y: number, w: number, h: number, a: string, b: string, amount = 0.5) {
  rect(ctx, x, y, w, h, a);
  if (amount <= 0) return;
  ctx.fillStyle = b;
  const m = [0, 0.5, 0.75, 0.25];
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const t = m[((j & 1) << 1) | (i & 1)];
      if (t < amount) ctx.fillRect(x + i, y + j, 1, 1);
    }
}

/** Vertical banded gradient (no smooth gradients in pixel art). */
export function bands(ctx: Ctx, x: number, y: number, w: number, h: number, colors: string[]) {
  const n = colors.length;
  for (let i = 0; i < n; i++) {
    const y0 = y + Math.floor((h * i) / n);
    const y1 = y + Math.floor((h * (i + 1)) / n);
    rect(ctx, x, y0, w, y1 - y0, colors[i]);
  }
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const v = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  return [parseInt(v.slice(0, 2), 16), parseInt(v.slice(2, 4), 16), parseInt(v.slice(4, 6), 16)];
}

const toHex = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');

/** Mix two hex colours. */
export function mix(a: string, b: string, t: number): string {
  const [r1, g1, b1] = hexToRgb(a);
  const [r2, g2, b2] = hexToRgb(b);
  return `#${toHex(r1 + (r2 - r1) * t)}${toHex(g1 + (g2 - g1) * t)}${toHex(b1 + (b2 - b1) * t)}`;
}

export function shade(hex: string, amt: number): string {
  return amt >= 0 ? mix(hex, '#ffffff', amt) : mix(hex, '#000000', -amt);
}

export function rgba(hex: string, alpha: number): string {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r},${g},${b},${alpha})`;
}

/**
 * Adds a 1px outline around opaque pixels of a surface (classic sprite outline).
 * Runs once per cached sprite frame, never per animation frame.
 */
export function outline(s: Surface, color: string) {
  const { width: w, height: h } = s.canvas;
  const img = s.ctx.getImageData(0, 0, w, h);
  const d = img.data;
  const [r, g, b] = hexToRgb(color);
  const opaque = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && d[(y * w + x) * 4 + 3] > 0;
  const marks: number[] = [];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (opaque(x, y)) continue;
      if (opaque(x - 1, y) || opaque(x + 1, y) || opaque(x, y - 1) || opaque(x, y + 1)) marks.push(y * w + x);
    }
  for (const i of marks) {
    d[i * 4] = r;
    d[i * 4 + 1] = g;
    d[i * 4 + 2] = b;
    d[i * 4 + 3] = 255;
  }
  s.ctx.putImageData(img, 0, 0);
}

/** Draw a sprite from a palette-indexed string map ('.' = transparent). */
export function sprite(ctx: Ctx, map: string[], palette: Record<string, string>, x: number, y: number, flip = false) {
  const w = map[0]?.length ?? 0;
  for (let j = 0; j < map.length; j++) {
    const row = map[j];
    for (let i = 0; i < row.length; i++) {
      const c = row[i];
      if (c === '.' || c === ' ') continue;
      const col = palette[c];
      if (!col) continue;
      ctx.fillStyle = col;
      ctx.fillRect(x + (flip ? w - 1 - i : i), y + j, 1, 1);
    }
  }
}

export function browserFactory(): CanvasFactory {
  return (w, h) => {
    const canvas = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h });
    const ctx = canvas.getContext('2d', { willReadFrequently: true }) as unknown as Ctx;
    ctx.imageSmoothingEnabled = false;
    return { canvas, ctx };
  };
}
