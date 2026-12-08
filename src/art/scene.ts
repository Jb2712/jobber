/**
 * Arena scene renderer: five venues, adaptive to any logical size.
 * Static layers are cached; crowd, mascot, lights and particles animate.
 */
import type { ArenaKey } from '../game/config';
import { drawText, drawTextCentered, textWidth } from './font3x5';
import { blitMascot, MascotCache, POSE_FPS, type MascotPose } from './mascot';
import { BRAND, HAIR, SHIRTS, SKIN, VENUE_PALETTES, type VenuePalette } from './palette';
import { bands, dither, hashStr, line, mix, mulberry32, px, rect, rgba, shade, type CanvasFactory, type Ctx, type Surface } from './pixel';

export interface SceneState {
  arena: ArenaKey;
  /** 0..1 how full the venue is */
  crowd: number;
  /** 0..1 crowd excitement (decays after a pop) */
  hype: number;
  pose: MascotPose;
  outfit: number;
  belt: boolean;
  /** Ring base position as fraction of height (0..1). */
  anchor?: number;
  /** Mascot horizontal position override in ring-relative units (-1..1); null = centre. */
  mascotX?: number | null;
  /** Entrance walk progress 0..1 down the ramp (null = in ring). */
  entrance?: number | null;
  decoration?: 'snow' | 'pumpkins' | 'confetti' | 'fireworks' | 'spotlights' | 'leaves' | null;
  reduced?: boolean;
}

interface Slot {
  x: number;
  y: number;
  size: 0 | 1 | 2 | 3;
  fill: number;
  skin: string;
  hair: string;
  shirt: string;
  phase: number;
  sign: boolean;
  shade: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  c: string;
  life: number;
  max: number;
  kind: 'confetti' | 'spark' | 'firework' | 'trail' | 'snow' | 'flash';
}

export interface Layout {
  w: number;
  h: number;
  ringX: number;
  ringW: number;
  matBack: number;
  matFront: number;
  apronBottom: number;
  inset: number;
  postH: number;
  feetY: number;
  floorBackY: number;
  /** Entrance stage (centred behind the ring) and ramp down to the ring. */
  stage: { x: number; y: number; w: number; h: number; rampTop: number; rampBottom: number } | null;
  /** Big screen above the stage. */
  screen: { x: number; y: number; w: number; h: number } | null;
  /** Highest y the crowd may reach. */
  crowdTop: number;
}

export function computeLayout(w: number, h: number, arena: ArenaKey, anchor = 0.84): Layout {
  const ringW = Math.max(96, Math.min(196, Math.round((w * 0.58) / 2) * 2));
  const matDepth = Math.round(ringW * 0.19);
  const apronH = Math.round(ringW * 0.1);
  const apronBottom = Math.round(h * anchor);
  const matFront = apronBottom - apronH;
  const matBack = matFront - matDepth;
  const ringX = Math.round((w - ringW) / 2);
  const inset = Math.round(ringW * 0.07);
  const postH = Math.round(ringW * 0.2);
  const floorBackY = matBack + 1;
  const avail = Math.max(20, floorBackY - 4);
  let stage: Layout['stage'] = null;
  let screen: Layout['screen'] = null;
  let crowdTop = 0;
  if (arena === 'gym') crowdTop = floorBackY - 22;
  else if (arena === 'hall') crowdTop = floorBackY - 34;
  else {
    const rampLen = Math.round(Math.min(arena === 'arena' ? 26 : 34, avail * 0.38));
    const sw = Math.round(ringW * (arena === 'arena' ? 0.42 : 0.5));
    const sh = arena === 'arena' ? 12 : 16;
    const sy = floorBackY - rampLen;
    stage = { x: Math.round((w - sw) / 2), y: sy, w: sw, h: sh, rampTop: sy, rampBottom: matBack - 1 };
    if (arena !== 'arena') {
      const tw = Math.round(ringW * (arena === 'stadium' ? 0.7 : 0.6));
      const th = Math.round(tw * 0.42);
      const ty = Math.max(4, sy - sh - th - 4);
      screen = { x: Math.round((w - tw) / 2), y: ty, w: tw, h: th };
    }
    crowdTop = arena === 'arena' ? floorBackY - Math.min(52, avail * 0.72) : arena === 'tv' ? floorBackY - Math.min(64, avail * 0.8) : floorBackY - Math.min(110, avail * 0.9);
  }
  return { w, h, ringX, ringW, matBack, matFront, apronBottom, inset, postH, feetY: matBack + Math.round(matDepth * 0.62), floorBackY, stage, screen, crowdTop: Math.round(crowdTop) };
}

/** Half-width of the ramp at a given y (perspective: narrower near the stage). */
function rampHalf(L: Layout, y: number): number {
  if (!L.stage) return 0;
  const t = (y - L.stage.rampTop) / Math.max(1, L.stage.rampBottom - L.stage.rampTop);
  return Math.round(L.stage.w * 0.22 + t * L.ringW * 0.06);
}

function blocked(L: Layout, x: number, y: number): boolean {
  if (L.stage) {
    const s = L.stage;
    if (y >= s.y - s.h - 3 && y <= s.y + 2 && x >= s.x - 3 && x <= s.x + s.w + 3) return true;
    if (y > s.rampTop && y <= s.rampBottom + 2 && Math.abs(x - L.w / 2) <= rampHalf(L, y) + 4) return true;
  }
  if (L.screen) {
    const c = L.screen;
    if (y >= c.y - 2 && y <= L.stage!.y && x >= c.x - 4 && x <= c.x + c.w + 4) return true;
  }
  return false;
}

const CAPACITY: Record<ArenaKey, number> = { gym: 26, hall: 90, arena: 260, tv: 520, stadium: 900 };

function buildSlots(L: Layout, arena: ArenaKey, pal: VenuePalette): Slot[] {
  const rnd = mulberry32(hashStr(`${arena}:${L.w}x${L.h}`));
  const slots: Slot[] = [];
  const mk = (x: number, y: number, size: Slot['size'], depth: number): Slot => ({
    x,
    y,
    size,
    fill: rnd(),
    skin: SKIN[Math.floor(rnd() * SKIN.length)],
    hair: HAIR[Math.floor(rnd() * HAIR.length)],
    shirt: SHIRTS[Math.floor(rnd() * SHIRTS.length)],
    phase: rnd() * Math.PI * 2,
    sign: size >= 2 && rnd() < 0.12,
    shade: depth * pal.crowdShade,
  });
  const base = L.floorBackY;
  const rows: { dy: number; size: Slot['size'] }[] = [];
  if (arena === 'gym') {
    rows.push({ dy: 2, size: 3 }, { dy: 11, size: 3 });
  } else if (arena === 'hall') {
    for (let r = 0; r < 4; r++) rows.push({ dy: 2 + r * 8, size: r < 2 ? 3 : 2 });
  } else {
    let dy = 2;
    let r = 0;
    while (base - dy > L.crowdTop) {
      const size: Slot['size'] = r < 2 ? 3 : r < 5 ? 2 : r < 9 ? 1 : 0;
      rows.push({ dy, size });
      dy += size === 3 ? 8 : size === 2 ? 6 : size === 1 ? 4 : 3;
      r++;
    }
  }
  rows.forEach((row, ri) => {
    const gap = arena === 'gym' ? 9 : [2, 3, 5, 7][row.size];
    const y = base - row.dy;
    const depth = Math.min(1, ri / Math.max(4, rows.length));
    for (let x = 2 + (ri % 2) * Math.ceil(gap / 2); x < L.w - 2; x += gap + (arena === 'gym' ? Math.floor(rnd() * 5) : 0)) {
      if (blocked(L, x, y)) continue;
      slots.push(mk(x, y, row.size, depth));
    }
  });
  return slots.filter((s) => s.y > 6);
}

function drawPerson(ctx: Ctx, s: Slot, bob: number, armsUp: boolean, signUp: boolean, bgMix: string) {
  const shirt = s.shade ? mix(s.shirt, bgMix, s.shade) : s.shirt;
  const skin = s.shade ? mix(s.skin, bgMix, s.shade) : s.skin;
  const hair = s.shade ? mix(s.hair, bgMix, s.shade) : s.hair;
  const y = s.y - bob;
  switch (s.size) {
    case 0:
      px(ctx, s.x, y - 2, skin);
      px(ctx, s.x, y - 1, shirt);
      if (armsUp) px(ctx, s.x + 1, y - 3, skin);
      break;
    case 1:
      px(ctx, s.x, y - 3, skin);
      rect(ctx, s.x - 1, y - 2, 3, 2, shirt);
      if (armsUp) {
        px(ctx, s.x - 1, y - 3, skin);
        px(ctx, s.x + 1, y - 3, skin);
      }
      break;
    case 2:
      rect(ctx, s.x, y - 5, 2, 2, skin);
      rect(ctx, s.x, y - 5, 2, 1, hair);
      rect(ctx, s.x - 1, y - 3, 4, 3, shirt);
      if (armsUp) {
        rect(ctx, s.x - 1, y - 6, 1, 3, skin);
        rect(ctx, s.x + 2, y - 6, 1, 3, skin);
      }
      if (signUp) {
        rect(ctx, s.x - 2, y - 10, 6, 4, BRAND.cream);
        rect(ctx, s.x - 1, y - 9, 4, 1, BRAND.red);
      }
      break;
    case 3:
      rect(ctx, s.x - 1, y - 8, 3, 3, skin);
      rect(ctx, s.x - 1, y - 8, 3, 1, hair);
      rect(ctx, s.x - 2, y - 5, 5, 5, shirt);
      rect(ctx, s.x - 2, y - 5, 5, 1, shade(shirt, 0.12));
      if (armsUp) {
        rect(ctx, s.x - 3, y - 9, 1, 5, skin);
        rect(ctx, s.x + 3, y - 9, 1, 5, skin);
      } else {
        rect(ctx, s.x - 3, y - 4, 1, 3, shirt);
        rect(ctx, s.x + 3, y - 4, 1, 3, shirt);
      }
      if (signUp) {
        rect(ctx, s.x - 4, y - 15, 9, 6, BRAND.cream);
        rect(ctx, s.x - 3, y - 14, 7, 1, BRAND.red);
        rect(ctx, s.x - 3, y - 12, 5, 1, BRAND.ink);
      }
      break;
  }
}

// ---------------------------------------------------------------- venues

function drawGymBack(ctx: Ctx, L: Layout, pal: VenuePalette, rnd: () => number) {
  bands(ctx, 0, 0, L.w, L.h, pal.bg);
  // brick wall
  const wallBottom = L.floorBackY - 2;
  rect(ctx, 0, 0, L.w, wallBottom, pal.wallDark);
  for (let y = 0; y < wallBottom; y += 4) {
    const off = (y / 4) % 2 ? 4 : 0;
    for (let x = -off; x < L.w; x += 8) {
      const c = rnd() < 0.15 ? shade(pal.wall, -0.15) : rnd() < 0.1 ? shade(pal.wall, 0.08) : pal.wall;
      rect(ctx, x + 1, y + 1, 7, 3, c);
    }
  }
  // darkness falls off towards the top corners
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = rgba('#0b0809', 0.12);
    ctx.fillRect(0, 0, L.w, Math.round(wallBottom * (0.6 - i * 0.08)));
  }
  // roller door on the right
  const dw = Math.round(L.w * 0.18);
  const dx = L.w - dw - Math.round(L.w * 0.05);
  const dh = Math.round(wallBottom * 0.62);
  rect(ctx, dx - 1, wallBottom - dh - 1, dw + 2, dh + 1, '#1d1a1a');
  for (let y = wallBottom - dh; y < wallBottom; y += 2) rect(ctx, dx, y, dw, 1, y % 4 ? '#55585f' : '#45484f');
  // painted sign
  const sign = 'WRESTLING TONIGHT';
  const sw = textWidth(sign) + 6;
  const sx = Math.round(L.w * 0.1);
  const sy = Math.round(wallBottom * 0.28);
  rect(ctx, sx, sy, sw, 9, '#E6DDC8');
  rect(ctx, sx, sy + 8, sw, 1, '#B8AF9A');
  drawText(ctx, sign, sx + 3, sy + 2, BRAND.red);
  // folding chairs stacked against the wall
  for (let i = 0; i < 3; i++) {
    const cx = Math.round(L.w * 0.08) + i * 2;
    rect(ctx, cx, wallBottom - 12 + i, 1, 12 - i, '#8D9099');
    rect(ctx, cx + 6, wallBottom - 12 + i, 1, 12 - i, '#8D9099');
  }
  // floor
  rect(ctx, 0, wallBottom, L.w, L.h - wallBottom, pal.floor);
  dither(ctx, 0, wallBottom, L.w, 2, pal.floor, '#3a302c', 0.5);
}

function drawHallBack(ctx: Ctx, L: Layout, pal: VenuePalette) {
  bands(ctx, 0, 0, L.w, L.h, pal.bg);
  const wallBottom = L.floorBackY - 2;
  // wood panelling
  rect(ctx, 0, 0, L.w, wallBottom, pal.wall);
  for (let x = 0; x < L.w; x += 6) rect(ctx, x, 0, 1, wallBottom, pal.wallDark);
  rect(ctx, 0, Math.round(wallBottom * 0.55), L.w, 2, pal.wallDark);
  // ceiling beams
  rect(ctx, 0, 0, L.w, 6, '#2b2119');
  for (let x = 4; x < L.w; x += 30) rect(ctx, x, 6, 4, 3, '#2b2119');
  // stage with curtains at the back
  const sw = Math.round(L.w * 0.5);
  const sx = Math.round((L.w - sw) / 2);
  const st = Math.round(wallBottom * 0.12);
  const sb = Math.round(wallBottom * 0.62);
  rect(ctx, sx - 3, st - 3, sw + 6, sb - st + 6, '#3b2a1c');
  rect(ctx, sx, st, sw, sb - st, '#5c1820');
  for (let x = sx; x < sx + sw; x += 3) rect(ctx, x, st, 1, sb - st, '#4a1219');
  rect(ctx, sx, st, sw, 4, '#7a2430');
  // banner
  const ban = 'FRIDAY NIGHT FIGHTS';
  const bw = textWidth(ban) + 8;
  const bx = Math.round((L.w - bw) / 2);
  rect(ctx, bx, st + 7, bw, 9, BRAND.cream);
  drawText(ctx, ban, bx + 4, st + 9, '#2F4E86');
  // bunting
  for (let x = 0; x < L.w; x += 6) {
    const sag = Math.round(Math.sin((x / L.w) * Math.PI * 3) * 2) + 10;
    const c = [BRAND.red, BRAND.cream, '#2F4E86', BRAND.gold][(x / 6) % 4];
    rect(ctx, x, sag, 3, 2, c);
    px(ctx, x + 1, sag + 2, c);
  }
  // fluorescent tubes
  for (const fx of [0.22, 0.78]) {
    const x = Math.round(L.w * fx) - 10;
    rect(ctx, x, 8, 20, 2, '#F0F6F4');
    rect(ctx, x - 1, 7, 22, 1, '#8a8f95');
  }
  rect(ctx, 0, wallBottom, L.w, L.h - wallBottom, pal.floor);
  for (let x = 0; x < L.w; x += 9) rect(ctx, x, wallBottom, 1, L.h - wallBottom, '#33251b');
}

function drawArenaBack(ctx: Ctx, L: Layout, pal: VenuePalette) {
  bands(ctx, 0, 0, L.w, L.h, pal.bg);
  const top = Math.max(16, L.crowdTop - 4);
  // bleacher structure
  rect(ctx, 0, top, L.w, L.floorBackY - top, pal.wallDark);
  for (let y = L.floorBackY - 2; y > top; y -= 4) rect(ctx, 0, y, L.w, 1, pal.wall);
  // upper wall + hanging banners
  rect(ctx, 0, top - 14, L.w, 14, '#151826');
  const banners = [BRAND.red, '#2F4E86', BRAND.gold, BRAND.red, '#2F4E86'];
  const n = Math.max(3, Math.floor(L.w / 60));
  for (let i = 0; i < n; i++) {
    const x = Math.round(((i + 0.5) / n) * L.w) - 5;
    rect(ctx, x, top - 13, 10, 14, banners[i % banners.length]);
    rect(ctx, x + 2, top - 10, 6, 1, BRAND.cream);
    rect(ctx, x, top + 1, 5, 2, banners[i % banners.length]);
    rect(ctx, x + 5, top + 1, 5, 1, banners[i % banners.length]);
  }
  // small scoreboard hanging over the ring
  const sbw = 34;
  const sbx = Math.round((L.w - sbw) / 2);
  rect(ctx, sbx - 1, 2, sbw + 2, 12, '#0a0b12');
  rect(ctx, sbx, 3, sbw, 10, '#101626');
  drawTextCentered(ctx, 'JOBBER', L.w / 2, 5, BRAND.gold);
  line(ctx, L.w / 2, 0, L.w / 2, 2, '#3a3f52', 1);
  drawStageAndRamp(ctx, L, pal, 'arena');
  rect(ctx, 0, L.floorBackY - 1, L.w, L.h - L.floorBackY + 1, pal.floor);
}

function drawTvBack(ctx: Ctx, L: Layout, pal: VenuePalette) {
  bands(ctx, 0, 0, L.w, L.h, pal.bg);
  const top = Math.max(10, L.crowdTop - 4);
  rect(ctx, 0, top, L.w, L.floorBackY - top, pal.wallDark);
  for (let y = L.floorBackY - 2; y > top; y -= 3) rect(ctx, 0, y, L.w, 1, pal.wall);
  // LED ribbon board between tiers
  const ry = L.floorBackY - 36;
  rect(ctx, 0, ry, L.w, 4, '#0a0a10');
  for (let x = 0; x < L.w; x += 2) px(ctx, x, ry + 1, x % 8 < 4 ? BRAND.red : '#5e1a22');
  // truss across the top
  rect(ctx, 0, 3, L.w, 2, '#3c4050');
  for (let x = 0; x < L.w; x += 4) line(ctx, x, 3, x + 2, 5, '#2a2d39', 1);
  drawStageAndRamp(ctx, L, pal, 'tv');
  rect(ctx, 0, L.floorBackY - 1, L.w, L.h - L.floorBackY + 1, pal.floor);
}

function drawStadiumBack(ctx: Ctx, L: Layout, pal: VenuePalette, rnd: () => number) {
  bands(ctx, 0, 0, L.w, L.h, pal.bg);
  // stars + moon
  for (let i = 0; i < L.w * 0.6; i++) px(ctx, Math.floor(rnd() * L.w), Math.floor(rnd() * L.h * 0.35), rnd() < 0.2 ? '#fff6dc' : '#7d86a8');
  const mx = Math.round(L.w * 0.86);
  rect(ctx, mx - 3, 6, 7, 7, '#F2EAD0');
  rect(ctx, mx - 4, 7, 9, 5, '#F2EAD0');
  px(ctx, mx, 8, '#d8cfb2');
  px(ctx, mx + 2, 10, '#d8cfb2');
  // upper deck silhouette
  const top = Math.max(16, L.crowdTop - 6);
  rect(ctx, 0, top, L.w, L.floorBackY - top, pal.wallDark);
  // floodlight towers
  for (const fx of [0.05, 0.95]) {
    const x = Math.round(L.w * fx);
    rect(ctx, x - 1, top - 24, 2, 26, '#262c40');
    rect(ctx, x - 5, top - 28, 11, 5, '#3a425c');
    for (let i = 0; i < 4; i++) px(ctx, x - 4 + i * 3, top - 26, '#fff9e6');
  }
  // deck rims
  rect(ctx, 0, L.floorBackY - 46, L.w, 2, '#20283e');
  rect(ctx, 0, top, L.w, 2, '#20283e');
  drawStageAndRamp(ctx, L, pal, 'stadium');
  rect(ctx, 0, L.floorBackY - 1, L.w, L.h - L.floorBackY + 1, pal.floor);
}

function drawStageAndRamp(ctx: Ctx, L: Layout, pal: VenuePalette, kind: 'arena' | 'tv' | 'stadium') {
  if (!L.stage) return;
  const { x, y, w, h: sh } = L.stage;
  // big screen (dynamic content is drawn each frame on top)
  if (L.screen) {
    const c = L.screen;
    rect(ctx, c.x - 2, c.y - 2, c.w + 4, c.h + 4, '#0b0c12');
    rect(ctx, c.x, c.y, c.w, c.h, '#121a33');
    rect(ctx, c.x - 2, c.y + c.h + 2, c.w + 4, 1, '#2b3042');
    // support legs
    rect(ctx, c.x + 4, c.y + c.h + 2, 2, y - sh - (c.y + c.h + 2), '#1b1d28');
    rect(ctx, c.x + c.w - 6, c.y + c.h + 2, 2, y - sh - (c.y + c.h + 2), '#1b1d28');
    if (kind === 'stadium') {
      const sw2 = Math.round(c.w * 0.4);
      const shh = Math.round(c.h * 0.7);
      for (const sx of [c.x - sw2 - 8, c.x + c.w + 8]) {
        rect(ctx, sx - 1, c.y + 5, sw2 + 2, shh + 2, '#0b0c12');
        rect(ctx, sx, c.y + 6, sw2, shh, '#121a33');
        dither(ctx, sx, c.y + 6, sw2, shh, '#121a33', '#1d2b55', 0.3);
      }
    }
  }
  // entrance set: framed curtain / LED wall
  rect(ctx, x - 2, y - sh - 2, w + 4, sh + 2, '#0d0e15');
  rect(ctx, x, y - sh, w, sh, kind === 'arena' ? '#3a1218' : '#160f1d');
  for (let i = x + 1; i < x + w - 1; i += 2) rect(ctx, i, y - sh, 1, sh, kind === 'arena' ? '#2a0d12' : '#22152c');
  rect(ctx, x - 2, y - sh - 2, w + 4, 1, pal.accent);
  rect(ctx, x + Math.round(w / 2) - 4, y - sh + 3, 8, sh - 3, '#07070b'); // tunnel
  // stage deck
  rect(ctx, x - 4, y, w + 8, 2, '#262836');
  rect(ctx, x - 4, y, w + 8, 1, pal.accent);
  // ramp to the ring
  for (let yy = y + 2; yy <= L.stage.rampBottom; yy++) {
    const half = rampHalf(L, yy);
    rect(ctx, L.w / 2 - half, yy, half * 2, 1, (yy - y) % 6 === 0 ? '#22242f' : '#1a1b24');
    px(ctx, L.w / 2 - half, yy, pal.accent);
    px(ctx, L.w / 2 + half - 1, yy, pal.accent);
  }
}

function drawRingBack(ctx: Ctx, L: Layout, pal: VenuePalette, arena: ArenaKey) {
  const { ringX, ringW, matBack, matFront, apronBottom, inset, postH } = L;
  const backL = ringX + inset;
  const backR = ringX + ringW - inset;
  // barricade (arena and up)
  if (arena !== 'gym' && arena !== 'hall') {
    rect(ctx, 0, L.floorBackY - 4, L.w, 4, '#20222c');
    rect(ctx, 0, L.floorBackY - 4, L.w, 1, '#3d4152');
  }
  // floor mats / apron shadow
  rect(ctx, ringX - 6, apronBottom, ringW + 12, 3, rgba('#000000', 0.45));
  // back posts
  for (const bx of [backL, backR - 2]) {
    rect(ctx, bx, matBack - Math.round(postH * 0.85), 2, Math.round(postH * 0.85), shade(pal.post, -0.2));
    rect(ctx, bx - 1, matBack - Math.round(postH * 0.85), 4, 2, pal.pad);
  }
  // back + side ropes (behind the wrestler)
  for (let i = 0; i < 3; i++) {
    const hb = Math.round(postH * 0.85 * (0.36 + i * 0.27));
    const hf = Math.round(postH * (0.36 + i * 0.27));
    const c = shade(pal.ropes[2 - i], -0.25);
    line(ctx, backL, matBack - hb, backR, matBack - hb, c, 1);
    line(ctx, backL, matBack - hb, ringX, matFront - hf, c, 1);
    line(ctx, backR, matBack - hb, ringX + ringW, matFront - hf, c, 1);
  }
  // mat (trapezoid, back edge inset)
  for (let y = matBack; y < matFront; y++) {
    const t = (y - matBack) / Math.max(1, matFront - matBack);
    const i = Math.round(inset * (1 - t));
    rect(ctx, ringX + i, y, ringW - i * 2, 1, t < 0.15 ? pal.matShade : pal.mat);
  }
  // mat texture + centre logo
  const cy = Math.round((matBack + matFront) / 2);
  dither(ctx, ringX + inset, matBack + 1, ringW - inset * 2, 2, pal.mat, pal.matShade, 0.25);
  void cy;
  // apron
  rect(ctx, ringX - 1, matFront, ringW + 2, apronBottom - matFront, pal.apron);
  rect(ctx, ringX - 1, matFront, ringW + 2, 1, shade(pal.apron, 0.2));
  const label = arena === 'gym' ? 'INDIE WRESTLING' : arena === 'hall' ? 'UNION HALL' : 'JOBBER';
  drawTextCentered(ctx, label, L.w / 2, Math.round((matFront + apronBottom) / 2) - 2, pal.apronText);
  if (arena === 'tv' || arena === 'stadium') {
    rect(ctx, ringX + 4, apronBottom - 2, ringW - 8, 1, pal.accent);
  }
}

function drawRingside(ctx: Ctx, L: Layout, arena: ArenaKey) {
  if (arena === 'tv' || arena === 'stadium' || arena === 'arena') {
    // commentary desk at ringside
    const dw = Math.min(34, Math.round(L.ringW * 0.24));
    const dx = L.ringX + L.ringW + 8;
    if (dx + dw < L.w - 2) {
      const dy = L.apronBottom - 9;
      for (let i = 0; i < 2; i++) {
        const hx = dx + 7 + i * 14;
        rect(ctx, hx - 1, dy - 7, 3, 3, SKIN[i * 2 + 1]);
        rect(ctx, hx - 2, dy - 4, 5, 4, i ? '#2a2a33' : '#343B50');
        px(ctx, hx - 2, dy - 7, '#111');
        px(ctx, hx + 2, dy - 6, '#111');
      }
      rect(ctx, dx, dy, dw, 8, '#1b1c25');
      rect(ctx, dx, dy, dw, 1, BRAND.gold);
      drawText(ctx, 'LIVE', dx + Math.round(dw / 2) - 7, dy + 2, BRAND.red);
    }
  }
  if (arena === 'tv' || arena === 'stadium') {
    // front-row silhouettes along the bottom edge
    const rnd = mulberry32(hashStr(`front${L.w}`));
    for (let x = 0; x < L.w; x += 5 + Math.floor(rnd() * 3)) {
      if (x > L.ringX - 4 && x < L.ringX + L.ringW + 4 && rnd() < 0.5) continue;
      const hh = 4 + Math.floor(rnd() * 3);
      const body = rnd() < 0.5 ? '#1a1c28' : '#20222f';
      rect(ctx, x, L.h - hh, 5, hh, body);
      rect(ctx, x + 1, L.h - hh - 3, 3, 3, '#262836');
      px(ctx, x + 1, L.h - hh - 3, '#33364a');
    }
  }
}

function drawRingFront(ctx: Ctx, L: Layout, pal: VenuePalette) {
  const { ringX, ringW, matFront, postH } = L;
  for (let i = 0; i < 3; i++) {
    const hf = Math.round(postH * (0.36 + i * 0.27));
    line(ctx, ringX, matFront - hf, ringX + ringW, matFront - hf, pal.ropes[2 - i], 1);
  }
  for (const fx of [ringX - 1, ringX + ringW - 1]) {
    rect(ctx, fx, matFront - postH, 3, postH + 1, pal.post);
    px(ctx, fx, matFront - postH, shade(pal.post, 0.3));
    // turnbuckle pads
    for (let i = 0; i < 3; i++) {
      const hf = Math.round(postH * (0.36 + i * 0.27));
      rect(ctx, fx - 1, matFront - hf - 1, 5, 3, pal.pad);
    }
  }
}

// ------------------------------------------------------------- the scene

export class ArenaScene {
  private factory: CanvasFactory;
  private mascots: MascotCache;
  private back: Surface | null = null;
  private ringBack: Surface | null = null;
  private ringFront: Surface | null = null;
  private slots: Slot[] = [];
  private key = '';
  private particles: Particle[] = [];
  private lastT = 0;
  layout: Layout | null = null;

  constructor(factory: CanvasFactory) {
    this.factory = factory;
    this.mascots = new MascotCache(factory);
  }

  private ensure(w: number, h: number, st: SceneState) {
    const key = `${st.arena}|${w}|${h}|${st.anchor ?? 0.84}`;
    if (key === this.key && this.back) return;
    this.key = key;
    const pal = VENUE_PALETTES[st.arena];
    const L = computeLayout(w, h, st.arena, st.anchor);
    this.layout = L;
    const rnd = mulberry32(hashStr(key));
    this.back = this.factory(w, h);
    const b = this.back.ctx;
    if (st.arena === 'gym') drawGymBack(b, L, pal, rnd);
    else if (st.arena === 'hall') drawHallBack(b, L, pal);
    else if (st.arena === 'arena') drawArenaBack(b, L, pal);
    else if (st.arena === 'tv') drawTvBack(b, L, pal);
    else drawStadiumBack(b, L, pal, rnd);
    this.ringBack = this.factory(w, h);
    drawRingBack(this.ringBack.ctx, L, pal, st.arena);
    this.ringFront = this.factory(w, h);
    drawRingFront(this.ringFront.ctx, L, pal);
    drawRingside(this.ringFront.ctx, L, st.arena);
    this.slots = buildSlots(L, st.arena, pal).slice(0, CAPACITY[st.arena]);
    this.particles = [];
  }

  /** Spawn a celebration effect. */
  burst(kind: 'confetti' | 'fireworks' | 'pyro' | 'flashes', intensity = 1) {
    const L = this.layout;
    if (!L) return;
    const rnd = Math.random;
    const colors = [BRAND.gold, BRAND.red, BRAND.cream, '#4E7FB8', '#F6D88A'];
    if (kind === 'confetti') {
      const n = Math.round(60 * intensity);
      for (let i = 0; i < n; i++)
        this.particles.push({ x: rnd() * L.w, y: -rnd() * 30, vx: (rnd() - 0.5) * 12, vy: 10 + rnd() * 25, c: colors[i % colors.length], life: 0, max: 3 + rnd() * 2, kind: 'confetti' });
    } else if (kind === 'pyro') {
      const xs = L.stage ? [L.stage.x + 2, L.stage.x + L.stage.w - 3] : [L.ringX, L.ringX + L.ringW];
      for (const x0 of xs)
        for (let i = 0; i < 26 * intensity; i++)
          this.particles.push({ x: x0, y: (L.stage?.y ?? L.matFront) - 16, vx: (rnd() - 0.5) * 14, vy: -50 - rnd() * 60, c: rnd() < 0.5 ? '#FFD77A' : '#FF8A3D', life: 0, max: 0.6 + rnd() * 0.5, kind: 'spark' });
    } else if (kind === 'fireworks') {
      const shells = Math.max(1, Math.round(3 * intensity));
      for (let s = 0; s < shells; s++) {
        const cx = L.w * (0.15 + rnd() * 0.7);
        const cy = L.h * (0.08 + rnd() * 0.22);
        const c = colors[Math.floor(rnd() * colors.length)];
        for (let i = 0; i < 28; i++) {
          const a = (i / 28) * Math.PI * 2;
          const sp = 18 + rnd() * 10;
          this.particles.push({ x: cx, y: cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, c, life: -s * 0.25, max: 1.2 + rnd() * 0.4, kind: 'firework' });
        }
      }
    } else if (kind === 'flashes') {
      for (let i = 0; i < 40 * intensity; i++) {
        const sl = this.slots[Math.floor(rnd() * this.slots.length)];
        if (sl) this.particles.push({ x: sl.x, y: sl.y - 4, vx: 0, vy: 0, c: '#FFFFFF', life: -rnd() * 1.5, max: 0.12, kind: 'flash' });
      }
    }
  }

  draw(ctx: Ctx, w: number, h: number, st: SceneState, tMs: number) {
    this.ensure(w, h, st);
    const L = this.layout!;
    const pal = VENUE_PALETTES[st.arena];
    const dt = Math.min(0.1, this.lastT ? (tMs - this.lastT) / 1000 : 0);
    this.lastT = tMs;
    const t = st.reduced ? 0 : tMs / 1000;

    ctx.drawImage(this.back!.canvas as CanvasImageSource, 0, 0);

    // dynamic screen content on the titantron / scoreboard
    if (st.arena === 'tv' || st.arena === 'stadium') this.drawScreen(ctx, L, st, t);

    // crowd
    const bgMix = pal.bg[pal.bg.length - 1];
    const hype = st.hype;
    for (const s of this.slots) {
      if (s.fill > st.crowd) continue;
      const active = !st.reduced && hype > 0.05;
      const speed = 3 + hype * 9;
      const bob = active ? (Math.sin(t * speed + s.phase) > 0.2 ? 1 : 0) * (hype > 0.6 && s.size >= 2 ? 2 : 1) : 0;
      const armsUp = active && Math.sin(t * 2.3 + s.phase * 3) < hype * 1.6 - 0.9;
      const signUp = s.sign && (st.reduced || hype > 0.3 || st.arena === 'tv' || st.arena === 'stadium');
      drawPerson(ctx, s, bob, armsUp, signUp, bgMix);
    }
    // phone lights in the stadium
    if (st.arena === 'stadium' && !st.reduced) {
      const rnd = mulberry32(Math.floor(t * 4));
      for (let i = 0; i < 26 * st.crowd; i++) {
        const sl = this.slots[Math.floor(rnd() * this.slots.length)];
        if (sl && sl.size <= 1) px(ctx, sl.x, sl.y - 4, '#FFF7D6');
      }
    }

    ctx.drawImage(this.ringBack!.canvas as CanvasImageSource, 0, 0);

    // lighting cones over the ring (drawn under the wrestler)
    this.drawLights(ctx, L, st, t);

    // mascot
    const fps = POSE_FPS[st.pose];
    const frame = st.reduced ? 0 : Math.floor(t * fps);
    const m = this.mascots.get({ pose: st.pose, frame, outfit: st.outfit, belt: st.belt });
    let mx = L.w / 2 + (st.mascotX ?? 0) * (L.ringW / 2 - 18);
    let my = L.feetY;
    let behindRing = false;
    if (st.entrance != null) {
      const p = Math.max(0, Math.min(1, st.entrance));
      if (L.stage) {
        // out of the tunnel, down the ramp, under the ropes
        const y0 = L.stage.y;
        const y1 = L.matBack - 1;
        if (p < 0.78) {
          my = y0 + (y1 - y0) * (p / 0.78);
          behindRing = true;
        } else {
          const q = (p - 0.78) / 0.22;
          my = y1 + (L.feetY - y1) * q - Math.sin(q * Math.PI) * 5;
          behindRing = q < 0.35;
        }
        mx = L.w / 2;
      } else {
        // small venues: walk in from the side, through the crowd
        mx = -12 + (L.w / 2 + 12) * p;
      }
    }
    if (behindRing) {
      // re-draw ring layer over the wrestler so the ropes sit in front of him
      blitMascot(ctx, m, mx, my);
      ctx.drawImage(this.ringBack!.canvas as CanvasImageSource, 0, 0);
    } else blitMascot(ctx, m, mx, my);

    ctx.drawImage(this.ringFront!.canvas as CanvasImageSource, 0, 0);

    // decorations
    if (st.decoration === 'pumpkins') this.drawPumpkins(ctx, L);
    if (st.decoration === 'snow' && !st.reduced) this.drawSnow(ctx, L, t);

    // particles
    if (!st.reduced) this.stepParticles(ctx, dt);

    // vignette for depth
    ctx.fillStyle = rgba('#000000', 0.18);
    ctx.fillRect(0, 0, L.w, 2);
    ctx.fillRect(0, L.h - 2, L.w, 2);
  }

  private drawScreen(ctx: Ctx, L: Layout, st: SceneState, t: number) {
    const c = L.screen;
    if (!c) return;
    const { x: tx, y: ty, w: tw, h: th } = c;
    const phase = Math.floor(t / 4) % 3;
    if (phase === 2 && st.hype > 0.25) {
      for (let y = 0; y < th; y += 2) rect(ctx, tx, ty + y, tw, 1, y % 4 ? '#2a3b6e' : '#22305a');
      drawTextCentered(ctx, 'LIVE', L.w / 2, ty + Math.round(th / 2) - 2, BRAND.red);
    } else {
      rect(ctx, tx, ty, tw, th, BRAND.ink);
      dither(ctx, tx, ty, tw, th, BRAND.ink, '#1a1a24', 0.25);
      const label = 'JOBBER';
      drawTextCentered(ctx, label, L.w / 2, ty + Math.round(th / 2) - 3, BRAND.cream);
      rect(ctx, Math.round(L.w / 2 - textWidth(label) / 2) - 1, ty + Math.round(th / 2) + 3, textWidth(label) + 2, 1, BRAND.red);
      if (Math.floor(t * 2) % 2) px(ctx, tx + 2, ty + 2, BRAND.red);
    }
  }

  private drawLights(ctx: Ctx, L: Layout, st: SceneState, t: number) {
    const pal = VENUE_PALETTES[st.arena];
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const cone = (x: number, y: number, tx: number, ty: number, spread: number, color: string, a: number) => {
      ctx.fillStyle = rgba(color, a);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(tx - spread, ty);
      ctx.lineTo(tx + spread, ty);
      ctx.closePath();
      ctx.fill();
    };
    const ringCx = L.w / 2;
    if (st.arena === 'gym') {
      const flick = st.reduced ? 1 : 0.85 + 0.15 * Math.sin(t * 13) * Math.sin(t * 7);
      const bx = Math.round(ringCx);
      ctx.globalCompositeOperation = 'source-over';
      line(ctx, bx, 0, bx, 8, '#2a2a2a', 1);
      rect(ctx, bx - 1, 9, 3, 3, '#FFE7A3');
      ctx.globalCompositeOperation = 'lighter';
      cone(bx, 11, ringCx, L.apronBottom, L.ringW * 0.62, pal.light, 0.1 * flick);
    } else if (st.arena === 'hall') {
      for (const fx of [0.22, 0.78]) cone(L.w * fx, 10, L.w * fx, L.apronBottom, L.ringW * 0.5, pal.light, 0.05);
    } else if (st.arena === 'arena') {
      for (const fx of [-0.3, 0.3]) {
        const x = ringCx + fx * L.ringW;
        ctx.globalCompositeOperation = 'source-over';
        rect(ctx, Math.round(x) - 3, 16, 6, 3, '#2b2f3c');
        ctx.globalCompositeOperation = 'lighter';
        cone(x, 19, ringCx + fx * L.ringW * 0.4, L.apronBottom, L.ringW * 0.38, pal.light, 0.09);
      }
    } else {
      const n = st.arena === 'stadium' ? 6 : 5;
      for (let i = 0; i < n; i++) {
        const x = ((i + 0.5) / n) * L.w;
        const sway = st.reduced ? 0 : Math.sin(t * (0.6 + i * 0.13) + i) * L.ringW * (0.25 + st.hype * 0.3);
        const color = [BRAND.gold, '#FFFFFF', BRAND.red, '#6A8FD8', BRAND.gold, '#FFFFFF'][i % 6];
        cone(x, 4, ringCx + sway, L.apronBottom, 8 + st.hype * 6, color, 0.07 + st.hype * 0.05);
      }
      cone(ringCx, 0, ringCx, L.apronBottom, L.ringW * 0.55, pal.light, 0.08);
    }
    ctx.restore();
  }

  private drawPumpkins(ctx: Ctx, L: Layout) {
    for (const x of [L.ringX - 10, L.ringX + L.ringW + 6]) {
      const y = L.apronBottom - 5;
      rect(ctx, x, y, 7, 5, '#D9783A');
      rect(ctx, x + 1, y - 1, 5, 1, '#D9783A');
      rect(ctx, x + 3, y - 2, 1, 1, '#3E8E5A');
      px(ctx, x + 2, y + 1, '#1a1208');
      px(ctx, x + 4, y + 1, '#1a1208');
      rect(ctx, x + 2, y + 3, 3, 1, '#1a1208');
    }
  }

  private drawSnow(ctx: Ctx, L: Layout, t: number) {
    const rnd = mulberry32(7);
    for (let i = 0; i < 70; i++) {
      const x0 = rnd() * L.w;
      const sp = 6 + rnd() * 10;
      const y = (rnd() * L.h + t * sp) % L.h;
      const x = (x0 + Math.sin(t + i) * 3 + L.w) % L.w;
      px(ctx, x, y, rnd() < 0.5 ? '#FFFFFF' : '#C9D6EA');
    }
  }

  private stepParticles(ctx: Ctx, dt: number) {
    const keep: Particle[] = [];
    for (const p of this.particles) {
      p.life += dt;
      if (p.life < 0) {
        keep.push(p);
        continue;
      }
      if (p.life > p.max) continue;
      if (p.kind === 'confetti') {
        p.vy = Math.min(p.vy + 6 * dt, 30);
        p.vx += Math.sin(p.life * 8 + p.x) * 4 * dt;
      } else if (p.kind === 'spark') {
        p.vy += 120 * dt;
      } else if (p.kind === 'firework') {
        p.vx *= 1 - 1.6 * dt;
        p.vy = p.vy * (1 - 1.6 * dt) + 14 * dt;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const fade = 1 - p.life / p.max;
      if (p.kind === 'flash') rect(ctx, p.x - 1, p.y - 1, 2, 2, p.c);
      else if (p.kind === 'confetti') rect(ctx, p.x, p.y, Math.floor(p.life * 6) % 2 ? 2 : 1, 1, p.c);
      else {
        ctx.globalAlpha = Math.max(0.2, fade);
        px(ctx, p.x, p.y, p.c);
        ctx.globalAlpha = 1;
      }
      keep.push(p);
    }
    this.particles = keep.length > 1500 ? keep.slice(-1500) : keep;
  }

  get busy() {
    return this.particles.length > 0;
  }
}
