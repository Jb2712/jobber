import { createCanvas } from '@napi-rs/canvas';
import fs from 'node:fs';
import { ArenaScene } from '../../src/art/scene';
import type { CanvasFactory, Ctx } from '../../src/art/pixel';
import { MILESTONES } from '../../src/game/config';

const factory: CanvasFactory = (w, h) => { const c = createCanvas(w, h); const ctx = c.getContext('2d') as unknown as Ctx; ctx.imageSmoothingEnabled = false; return { canvas: c, ctx }; };
const out = process.argv[2];
const [W, H, S] = (process.argv[3] || '288x162x4').split('x').map(Number);
const hype = Number(process.argv[4] ?? 0.2);
const sheet = createCanvas(W * S * 2 + 10, Math.ceil(MILESTONES.length / 2) * (H * S + 10));
const sc = sheet.getContext('2d'); sc.imageSmoothingEnabled = false; sc.fillStyle = '#000'; sc.fillRect(0, 0, sheet.width, sheet.height);
MILESTONES.forEach((m, i) => {
  const s = new ArenaScene(factory);
  const c = createCanvas(W, H); const ctx = c.getContext('2d') as unknown as Ctx; ctx.imageSmoothingEnabled = false;
  const st = { arena: m.key, crowd: m.crowd[1], hype, pose: (i % 2 ? 'flex' : 'idle') as any, outfit: i, belt: i === 4, anchor: 0.86 };
  s.draw(ctx, W, H, st, 1000);
  if (i >= 3) { s.burst('pyro'); s.burst('confetti'); }
  for (let t = 1000; t < 1800; t += 33) s.draw(ctx, W, H, st, t);
  sc.drawImage(c as any, (i % 2) * (W * S + 10), Math.floor(i / 2) * (H * S + 10), W * S, H * S);
});
fs.writeFileSync(out, sheet.toBuffer('image/png'));
