import { createCanvas } from '@napi-rs/canvas';
import fs from 'node:fs';
import { TIER_ICONS, UI_ICONS, BADGES, BELT_MAP, BELT_PALETTES, ICON_COLORS, runs, beltColor } from '../../src/art/icons';
const check = (name: string, set: Record<string, string[]>, w: number, h: number) => {
  for (const [k, m] of Object.entries(set)) {
    if (m.length !== h) console.log(name, k, 'rows', m.length);
    m.forEach((r, i) => { if (r.length !== w) console.log(name, k, 'row', i, 'len', r.length, r); });
  }
};
check('tier', TIER_ICONS, 9, 9); check('ui', UI_ICONS, 11, 11); check('badge', BADGES, 16, 16); check('belt', { belt: BELT_MAP }, 32, 14);
const S = 6; const c = createCanvas(1200, 900); const ctx = c.getContext('2d');
ctx.fillStyle = '#23232b'; ctx.fillRect(0, 0, 1200, 900);
const draw = (m: string[], x: number, y: number, col: (ch: string) => string | undefined) => { for (const r of runs(m, col)) { ctx.fillStyle = r.color; ctx.fillRect(x + r.x * S, y + r.y * S, r.w * S, S); } };
let x = 10, y = 10;
for (const m of Object.values(TIER_ICONS)) { draw(m, x, y, (ch) => ch === 'x' ? '#F3EBDD' : undefined); x += 70; }
x = 10; y = 80;
for (const m of Object.values(UI_ICONS)) { draw(m, x, y, (ch) => ch === 'x' ? '#F3EBDD' : undefined); x += 75; if (x > 1100) { x = 10; y += 75; } }
x = 10; y += 90;
for (const m of Object.values(BADGES)) { draw(m, x, y, (ch) => ICON_COLORS[ch]); x += 105; if (x > 1100) { x = 10; y += 105; } }
x = 10; y += 110;
for (const p of Object.values(BELT_PALETTES)) { const s2 = 3; for (const r of runs(BELT_MAP, beltColor(p))) { ctx.fillStyle = r.color; ctx.fillRect(x + r.x * s2, y + r.y * s2, r.w * s2, s2); } x += 105; }
fs.writeFileSync(process.argv[2], c.toBuffer('image/png'));
