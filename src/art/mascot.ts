/**
 * The mascot: an original mulleted rookie with a horseshoe moustache.
 * Drawn as a jointed pixel puppet, so every pose is a handful of angles.
 * His gear improves with each career stage (outfit 0..4).
 */
import { BRAND } from './palette';
import { line, outline, rect, px, type CanvasFactory, type Ctx, type Surface } from './pixel';

export type MascotPose = 'idle' | 'walk' | 'flex' | 'point' | 'celebrate' | 'slump' | 'taunt';

export const MASCOT_W = 34;
export const MASCOT_H = 46;
const FEET_Y = 42;
const CX = 17;

interface Outfit {
  trunks: string;
  trunksTrim: string;
  boots: string;
  bootTrim: string;
  pads: string;
  headband: string | null;
  tape: string | null;
  shades: boolean;
  robe: { body: string; trim: string } | null;
  star: string | null;
}

const OUTFITS: Outfit[] = [
  // 0 independent: hand-me-down gear
  { trunks: '#55555E', trunksTrim: '#55555E', boots: '#26262E', bootTrim: '#26262E', pads: '#7B7B84', headband: null, tape: '#E6E0D2', shades: false, robe: null, star: null },
  // 1 developmental: first proper gear in red
  { trunks: BRAND.red, trunksTrim: BRAND.cream, boots: '#26262E', bootTrim: BRAND.red, pads: '#26262E', headband: BRAND.red, tape: '#E6E0D2', shades: false, robe: null, star: null },
  // 2 television: star on the trunks, matching boots
  { trunks: BRAND.red, trunksTrim: BRAND.gold, boots: BRAND.red, bootTrim: BRAND.cream, pads: BRAND.cream, headband: BRAND.red, tape: null, shades: false, robe: null, star: BRAND.gold },
  // 3 main event: black and gold, shades, entrance robe
  { trunks: '#1B1B22', trunksTrim: BRAND.gold, boots: BRAND.cream, bootTrim: BRAND.red, pads: '#1B1B22', headband: BRAND.gold, tape: null, shades: true, robe: { body: BRAND.red, trim: BRAND.gold }, star: BRAND.gold },
  // 4 world champion: gold everything
  { trunks: BRAND.gold, trunksTrim: BRAND.red, boots: BRAND.gold, bootTrim: BRAND.red, pads: BRAND.red, headband: BRAND.red, tape: null, shades: true, robe: { body: BRAND.gold, trim: BRAND.red }, star: BRAND.red },
];

const SKIN = '#E2AA7E';
const SKIN_SHADE = '#B9825A';
const SKIN_LIGHT = '#F2C79F';
const HAIR = '#2B1D14';
const HAIR_LIGHT = '#4A3322';

interface Arm {
  a1: number; // upper arm angle from straight down, outward positive (deg)
  a2: number; // forearm absolute angle
}
interface PoseFrame {
  dy: number; // whole-body vertical offset
  left: Arm;
  right: Arm;
  feet: [number, number, number, number]; // lx, ly, rx, ry relative to CX / FEET_Y
  head: number; // head vertical offset (slump)
  lean: number; // torso horizontal lean
  robe: boolean;
  beltUp: boolean;
}

function frames(pose: MascotPose): PoseFrame[] {
  const base = (o: Partial<PoseFrame>): PoseFrame => ({
    dy: 0,
    left: { a1: 18, a2: 12 },
    right: { a1: 18, a2: 12 },
    feet: [-4, 0, 4, 0],
    head: 0,
    lean: 0,
    robe: false,
    beltUp: false,
    ...o,
  });
  switch (pose) {
    case 'idle':
      return [base({}), base({ dy: 1, left: { a1: 16, a2: 10 }, right: { a1: 16, a2: 10 } })];
    case 'walk':
      return [
        base({ robe: true, left: { a1: -18, a2: -10 }, right: { a1: 26, a2: 30 }, feet: [-5, 0, 3, -1] }),
        base({ robe: true, dy: 1, left: { a1: 4, a2: 6 }, right: { a1: 8, a2: 10 }, feet: [-2, 0, 2, 0] }),
        base({ robe: true, left: { a1: 26, a2: 30 }, right: { a1: -18, a2: -10 }, feet: [-3, -1, 5, 0] }),
        base({ robe: true, dy: 1, left: { a1: 8, a2: 10 }, right: { a1: 4, a2: 6 }, feet: [-2, 0, 2, 0] }),
      ];
    case 'flex':
      return [
        base({ left: { a1: 92, a2: 178 }, right: { a1: 92, a2: 178 }, feet: [-5, 0, 5, 0] }),
        base({ dy: 1, left: { a1: 88, a2: 172 }, right: { a1: 88, a2: 172 }, feet: [-5, 0, 5, 0] }),
      ];
    case 'point':
      return [
        base({ right: { a1: 128, a2: 132 }, left: { a1: 38, a2: -30 } }),
        base({ right: { a1: 134, a2: 138 }, left: { a1: 38, a2: -30 } }),
      ];
    case 'taunt':
      return [
        base({ left: { a1: 150, a2: 160 }, right: { a1: 40, a2: -32 }, feet: [-5, 0, 5, 0] }),
        base({ left: { a1: 160, a2: 168 }, right: { a1: 40, a2: -32 }, feet: [-5, 0, 5, 0], dy: 1 }),
      ];
    case 'celebrate':
      return [
        base({ beltUp: true, left: { a1: 150, a2: 166 }, right: { a1: 150, a2: 166 }, feet: [-3, 0, 3, 0] }),
        base({ beltUp: true, dy: -3, left: { a1: 158, a2: 172 }, right: { a1: 158, a2: 172 }, feet: [-2, 0, 2, 0] }),
        base({ beltUp: true, dy: -5, left: { a1: 162, a2: 176 }, right: { a1: 162, a2: 176 }, feet: [-2, -1, 2, -1] }),
        base({ beltUp: true, dy: -2, left: { a1: 156, a2: 170 }, right: { a1: 156, a2: 170 }, feet: [-3, 0, 3, 0] }),
      ];
    case 'slump':
      return [
        base({ dy: 1, head: 2, lean: 0, left: { a1: 4, a2: 0 }, right: { a1: 4, a2: 0 }, feet: [-3, 0, 3, 0] }),
        base({ dy: 1, head: 2, lean: 0, left: { a1: 3, a2: -2 }, right: { a1: 5, a2: 2 }, feet: [-3, 0, 3, 0] }),
      ];
  }
}

export const POSE_FPS: Record<MascotPose, number> = { idle: 2, walk: 7, flex: 3, point: 3, taunt: 3, celebrate: 7, slump: 1 };

export function frameCount(pose: MascotPose) {
  return frames(pose).length;
}

function rad(d: number) {
  return (d * Math.PI) / 180;
}

function drawArm(ctx: Ctx, sx: number, sy: number, side: -1 | 1, arm: Arm, o: Outfit): [number, number] {
  const L1 = 6;
  const L2 = 6;
  const ex = sx + side * Math.sin(rad(arm.a1)) * L1;
  const ey = sy + Math.cos(rad(arm.a1)) * L1;
  const hx = ex + side * Math.sin(rad(arm.a2)) * L2;
  const hy = ey + Math.cos(rad(arm.a2)) * L2;
  line(ctx, sx, sy, ex, ey, SKIN, 3);
  line(ctx, ex, ey, hx, hy, SKIN, 3);
  // bicep highlight
  px(ctx, Math.round((sx + ex) / 2), Math.round((sy + ey) / 2) - 1, SKIN_LIGHT);
  if (o.tape) {
    const tx = ex + (hx - ex) * 0.75;
    const ty = ey + (hy - ey) * 0.75;
    rect(ctx, Math.round(tx) - 1, Math.round(ty) - 1, 3, 2, o.tape);
  }
  rect(ctx, Math.round(hx) - 1, Math.round(hy) - 1, 3, 3, SKIN);
  return [Math.round(hx), Math.round(hy)];
}

function drawBeltPlate(ctx: Ctx, x: number, y: number, horizontal = true) {
  // strap
  if (horizontal) rect(ctx, x - 7, y, 15, 3, '#1A1A1F');
  // plate
  rect(ctx, x - 3, y - 1, 7, 5, BRAND.gold);
  rect(ctx, x - 2, y, 5, 3, '#F6D88A');
  px(ctx, x, y + 1, BRAND.red);
  px(ctx, x - 3, y - 1, '#A8843A');
  px(ctx, x + 3, y + 3, '#A8843A');
}

export interface MascotOptions {
  pose: MascotPose;
  frame: number;
  outfit: number;
  belt: boolean;
}

/** Draw one mascot frame into a MASCOT_W×MASCOT_H surface (feet at y=42). */
export function drawMascot(s: Surface, opt: MascotOptions) {
  const ctx = s.ctx;
  const o = OUTFITS[Math.max(0, Math.min(4, opt.outfit))];
  const fs = frames(opt.pose);
  const f = fs[((opt.frame % fs.length) + fs.length) % fs.length];
  const dy = f.dy;
  const hipY = FEET_Y - 13 + dy;
  const waistY = hipY - 2;
  const shoulderY = FEET_Y - 24 + dy;
  const cx = CX + f.lean;

  // robe behind body
  const robe = f.robe && o.robe;
  if (robe) {
    // back panel flares out towards the hem
    for (let i = 0; i < 19; i++) {
      const half = 6 + Math.floor(i / 5);
      rect(ctx, cx - half, shoulderY + i, half * 2 + 1, 1, o.robe!.body);
    }
    rect(ctx, cx - 9, shoulderY + 18, 19, 2, o.robe!.trim);
  }

  // back hair (mullet) spilling onto the shoulders behind the neck
  rect(ctx, cx - 3, shoulderY - 4 + f.head, 7, 5, HAIR);
  rect(ctx, cx - 4, shoulderY - 1 + f.head, 9, 2, HAIR);

  // legs
  const [lx, ly, rx, ry] = f.feet;
  const lHip: [number, number] = [cx - 2, hipY];
  const rHip: [number, number] = [cx + 2, hipY];
  const lFoot: [number, number] = [CX + lx, FEET_Y + ly + Math.min(0, dy)];
  const rFoot: [number, number] = [CX + rx, FEET_Y + ry + Math.min(0, dy)];
  for (const [hip, foot] of [
    [lHip, lFoot],
    [rHip, rFoot],
  ] as const) {
    line(ctx, hip[0], hip[1], foot[0], foot[1] - 4, SKIN, 3);
    // kneepad
    const kx = Math.round((hip[0] + foot[0]) / 2);
    const ky = Math.round((hip[1] + foot[1] - 4) / 2) + 1;
    rect(ctx, kx - 1, ky - 1, 3, 3, o.pads);
    // boot
    rect(ctx, foot[0] - 2, foot[1] - 5, 4, 6, o.boots);
    rect(ctx, foot[0] - 2, foot[1] - 5, 4, 1, o.bootTrim);
    rect(ctx, foot[0] - 2, foot[1], 5, 1, o.boots);
  }

  // trunks
  rect(ctx, cx - 4, waistY, 9, 5, o.trunks);
  rect(ctx, cx - 4, waistY, 9, 1, o.trunksTrim);
  if (o.star) {
    px(ctx, cx + 2, waistY + 2, o.star);
    px(ctx, cx + 1, waistY + 2, o.star);
    px(ctx, cx + 3, waistY + 2, o.star);
    px(ctx, cx + 2, waistY + 1, o.star);
    px(ctx, cx + 2, waistY + 3, o.star);
  }

  // torso: V-shape
  for (let i = 0; i < 9; i++) {
    const half = 5 - Math.floor(i / 4);
    rect(ctx, cx - half, shoulderY + i, half * 2 + 1, 1, SKIN);
  }
  // chest + abs shading
  rect(ctx, cx - 3, shoulderY + 3, 3, 1, SKIN_SHADE);
  rect(ctx, cx + 1, shoulderY + 3, 3, 1, SKIN_SHADE);
  px(ctx, cx, shoulderY + 5, SKIN_SHADE);
  px(ctx, cx, shoulderY + 7, SKIN_SHADE);
  rect(ctx, cx - 4, shoulderY + 1, 2, 1, SKIN_LIGHT);

  // open robe: front panels over the torso sides, trimmed lapels
  if (robe) {
    rect(ctx, cx - 6, shoulderY, 3, 20, o.robe!.body);
    rect(ctx, cx + 4, shoulderY, 3, 20, o.robe!.body);
    rect(ctx, cx - 4, shoulderY, 1, 20, o.robe!.trim);
    rect(ctx, cx + 4, shoulderY, 1, 20, o.robe!.trim);
    rect(ctx, cx - 6, shoulderY - 1, 13, 1, o.robe!.trim); // collar
  }

  // belt on waist
  if (opt.belt && !(f.beltUp && opt.pose === 'celebrate')) drawBeltPlate(ctx, cx, waistY);

  // neck + head
  rect(ctx, cx - 1, shoulderY - 2 + f.head, 3, 2, SKIN);
  const hy = shoulderY - 9 + f.head;
  rect(ctx, cx - 3, hy, 7, 7, SKIN);
  rect(ctx, cx - 3, hy + 6, 7, 1, SKIN_SHADE); // jaw
  // hair top with quiff
  rect(ctx, cx - 4, hy - 2, 9, 3, HAIR);
  rect(ctx, cx - 1, hy - 3, 5, 1, HAIR);
  px(ctx, cx + 2, hy - 2, HAIR_LIGHT);
  rect(ctx, cx - 4, hy, 1, 3, HAIR); // sideburns
  rect(ctx, cx + 4, hy, 1, 3, HAIR);
  if (o.headband) rect(ctx, cx - 4, hy + 1, 9, 1, o.headband);
  // face
  if (o.shades) {
    rect(ctx, cx - 3, hy + 3, 7, 2, '#121218');
    px(ctx, cx - 2, hy + 3, '#5A6B8C');
    px(ctx, cx + 2, hy + 3, '#5A6B8C');
  } else {
    px(ctx, cx - 2, hy + 3, '#1A1210');
    px(ctx, cx + 2, hy + 3, '#1A1210');
    rect(ctx, cx - 2, hy + 2, 2, 1, HAIR); // brows
    rect(ctx, cx + 1, hy + 2, 2, 1, HAIR);
  }
  // horseshoe moustache
  rect(ctx, cx - 2, hy + 5, 5, 1, HAIR);
  px(ctx, cx - 2, hy + 6, HAIR);
  px(ctx, cx + 2, hy + 6, HAIR);
  if (opt.pose === 'slump') px(ctx, cx, hy + 6, '#7A3A2A');

  // arms (drawn last so they overlap torso)
  const lHand = drawArm(ctx, cx - 5, shoulderY + 1, -1, f.left, o);
  const rHand = drawArm(ctx, cx + 5, shoulderY + 1, 1, f.right, o);

  // belt held overhead
  if (opt.belt && f.beltUp && opt.pose === 'celebrate') {
    const bx = Math.round((lHand[0] + rHand[0]) / 2);
    const by = Math.min(lHand[1], rHand[1]) - 4;
    rect(ctx, lHand[0], by + 1, rHand[0] - lHand[0] + 1, 2, '#1A1A1F');
    drawBeltPlate(ctx, bx, by, false);
  }
}

export class MascotCache {
  private cache = new Map<string, Surface>();
  constructor(private factory: CanvasFactory) {}
  get(opt: MascotOptions): Surface {
    const n = frameCount(opt.pose);
    const frame = ((opt.frame % n) + n) % n;
    const key = `${opt.pose}|${frame}|${opt.outfit}|${opt.belt ? 1 : 0}`;
    let s = this.cache.get(key);
    if (!s) {
      s = this.factory(MASCOT_W, MASCOT_H);
      drawMascot(s, { ...opt, frame });
      outline(s, BRAND.ink);
      this.cache.set(key, s);
    }
    return s;
  }
}

/** Blit a cached mascot so its feet sit at (x, feetY) in scene coordinates. */
export function blitMascot(ctx: Ctx, m: Surface, x: number, feetY: number, flip = false) {
  const dx = Math.round(x - CX);
  const dy = Math.round(feetY - FEET_Y);
  if (flip) {
    ctx.save();
    ctx.translate(dx + MASCOT_W, dy);
    ctx.scale(-1, 1);
    ctx.drawImage(m.canvas as CanvasImageSource, 0, 0);
    ctx.restore();
  } else ctx.drawImage(m.canvas as CanvasImageSource, dx, dy);
}
