import { createCanvas } from '@napi-rs/canvas';
import fs from 'node:fs';
import { MascotCache, MASCOT_W, MASCOT_H, frameCount, type MascotPose } from '../../src/art/mascot';
import type { CanvasFactory, Ctx } from '../../src/art/pixel';

const factory: CanvasFactory = (w, h) => { const c = createCanvas(w, h); const ctx = c.getContext('2d') as unknown as Ctx; return { canvas: c, ctx }; };
const cache = new MascotCache(factory);
const poses: MascotPose[] = ['idle', 'walk', 'flex', 'point', 'taunt', 'celebrate', 'slump'];
const cols = 10, S = 5;
const sheet = createCanvas(cols * MASCOT_W * S, 5 * MASCOT_H * S + 10);
const sctx = sheet.getContext('2d');
sctx.fillStyle = '#343B50'; sctx.fillRect(0, 0, sheet.width, sheet.height);
sctx.imageSmoothingEnabled = false;
for (let outfit = 0; outfit < 5; outfit++) {
  let col = 0;
  for (const pose of poses) {
    const n = Math.min(frameCount(pose), pose === 'celebrate' ? 2 : 1);
    for (let f = 0; f < n && col < cols; f++) {
      const m = cache.get({ pose, frame: f, outfit, belt: outfit === 4 });
      sctx.drawImage(m.canvas as any, col * MASCOT_W * S, outfit * MASCOT_H * S, MASCOT_W * S, MASCOT_H * S);
      col++;
    }
  }
}
fs.writeFileSync(process.argv[2] || '/tmp/mascot.png', sheet.toBuffer('image/png'));
