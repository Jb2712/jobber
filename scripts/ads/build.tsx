/**
 * Renders the "Name a Royal Rumble winner" Meta ad as finished PNGs, from the game's own fonts,
 * colours, logo and Warehouse Gym art. Nothing here is served by the site.
 *
 *   npm run ads:build            → marketing/ads/jobber-royal-rumble-{feed,story}.png
 *
 * The arena is the live game's renderer (src/art/scene.ts) drawn as a still frame in headless
 * Chromium at the game's own integer pixel scale. The ring is left empty: the viewer supplies the pick.
 */
import fs from 'node:fs';
import path from 'node:path';
import { build } from 'esbuild';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { chromium } from 'playwright';
import { Wordmark } from '../../src/components/brand/Wordmark';
import { TIER_ICONS } from '../../src/art/icons';
import { iconSvg } from '../../src/game/share';
import { TIERS } from '../../src/game/config';

const OUT = path.join(process.cwd(), 'marketing/ads');
const LABEL = 'Sample question'; // the exact question is not in the bank, so it has never aired (see marketing/ads/README.md)

type Format = { name: string; width: number; height: number; css: string };

const FORMATS: Format[] = [
  {
    name: 'jobber-royal-rumble-feed',
    width: 1080,
    height: 1350,
    // Feed: copy in the top two thirds over the dark back wall, ring below, logo in a footer band.
    css: `
      .copy { top: 74px; }
      .q { --max: 172px; margin-top: 26px; }
      .follow { margin-top: 50px; font-size: 58px; }
      .rarer { margin-top: 38px; }
      .foot { bottom: 0; height: 128px; }
      .shade { background: linear-gradient(180deg, rgba(14,12,14,1) 0%, rgba(14,12,14,1) 50%, rgba(14,12,14,.95) 62%, rgba(14,12,14,.7) 68%, rgba(14,12,14,0) 77%); }
    `,
  },
  {
    name: 'jobber-royal-rumble-story',
    width: 1080,
    height: 1920,
    // Story: everything that matters sits between 300px from the top and 430px from the bottom,
    // clear of the profile bar and the reply box. The floor below is art only.
    css: `
      .copy { top: 300px; }
      .q { --max: 190px; margin-top: 34px; }
      .follow { margin-top: 66px; font-size: 64px; }
      .rarer { margin-top: 44px; }
      .foot { height: 110px; background: none; border: 0; justify-content: flex-start; padding-left: 76px; }
      .shade { background: linear-gradient(180deg, rgba(14,12,14,1) 0%, rgba(14,12,14,1) 50%, rgba(14,12,14,.95) 66%, rgba(14,12,14,.6) 70%, rgba(14,12,14,0) 75%); }
    `,
  },
];

/** Arena framing per format: ring base as a fraction of the height. */
const ANCHOR: Record<string, number> = { 'jobber-royal-rumble-feed': 0.9, 'jobber-royal-rumble-story': 0.845 };
/** Stories: keep every word between these lines, clear of the profile bar and the reply box. */
const STORY_SAFE = { top: 270, bottom: 1920 - 420 };

async function bundle(): Promise<string> {
  const r = await build({
    entryPoints: ['scripts/ads/entry.ts'],
    bundle: true,
    write: false,
    format: 'iife',
    target: 'es2020',
    plugins: [
      {
        name: 'no-set-lettering',
        setup(b) {
          // Only the arena's own import of the pixel font is swapped; the shim still measures text.
          b.onResolve({ filter: /\/font3x5$/ }, (a) => (a.importer.endsWith(`art${path.sep}scene.ts`) ? { path: path.resolve('scripts/ads/no-text.ts') } : undefined));
        },
      },
    ],
  });
  return r.outputFiles[0].text;
}

const font = (f: string) => fs.readFileSync(path.join('src/app/fonts', f)).toString('base64');

function page(f: Format, js: string): string {
  const wordmark = renderToStaticMarkup(createElement(Wordmark, { className: 'wordmark', title: 'JOBBER' }));
  const ladder = TIERS.filter((t) => t.key !== 'botch')
    .map((t) => `<span class="tile" style="background:${t.color};color:${t.ink}">${iconSvg(TIER_ICONS[t.icon], 'currentColor', 30)}</span>`)
    .join('');
  return `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face{font-family:Barlow;font-weight:800;font-style:italic;src:url(data:font/woff2;base64,${font('barlow-condensed-latin-800-italic.woff2')}) format('woff2')}
@font-face{font-family:Barlow;font-weight:700;src:url(data:font/woff2;base64,${font('barlow-condensed-latin-700-normal.woff2')}) format('woff2')}
@font-face{font-family:Barlow;font-weight:600;src:url(data:font/woff2;base64,${font('barlow-condensed-latin-600-normal.woff2')}) format('woff2')}
@font-face{font-family:Pixel;src:url(data:font/woff2;base64,${font('silkscreen-latin-400-normal.woff2')}) format('woff2')}
:root{--ink:#14141A;--ink2:#1B1B23;--red:#B52B38;--gold:#E3B95C;--cream:#F3EBDD;--cream-dim:#C9C1B2}
*{box-sizing:border-box;margin:0}
html,body{width:${f.width}px;height:${f.height}px;overflow:hidden;background:var(--ink)}
body{position:relative;font-family:Barlow,sans-serif;color:var(--cream);-webkit-font-smoothing:antialiased}
canvas.arena{position:absolute;inset:0;width:100%;height:100%;image-rendering:pixelated}
.shade{position:absolute;inset:0}
.copy{position:absolute;left:76px;right:76px}
.label{display:inline-block;font-family:Pixel;font-size:30px;letter-spacing:.06em;text-transform:uppercase;color:var(--gold);background:var(--ink2);border:3px solid #000;box-shadow:5px 5px 0 #000;padding:12px 16px 10px}
.q{font-weight:800;font-style:italic;text-transform:uppercase;line-height:.9;letter-spacing:.01em;color:var(--cream);text-shadow:6px 6px 0 #000}
.q span{display:block;white-space:nowrap;width:max-content}
.follow{font-weight:700;line-height:1.12;color:var(--cream);text-shadow:3px 3px 0 #000}
.follow .lead{display:block;color:var(--cream-dim)}
.hl{white-space:nowrap;background:var(--red);color:var(--cream);border:3px solid #000;box-shadow:5px 5px 0 #000;padding:0 .16em;margin:0 .04em;text-shadow:none}
.rarer{display:flex;align-items:center;gap:22px;font-weight:600;font-size:44px;color:var(--cream);text-shadow:2px 2px 0 #000}
.ladder{display:flex;align-items:flex-end;gap:8px}
.tile{display:grid;place-items:center;width:46px;height:46px;border:3px solid #000;box-shadow:3px 3px 0 #000}
.foot{position:absolute;left:0;right:0;display:flex;align-items:center;justify-content:center;gap:22px;background:var(--ink);border-top:4px solid var(--red)}
.wordmark{height:92px;width:auto}
.tag{font-weight:700;font-size:48px;color:var(--cream);white-space:nowrap;text-shadow:3px 3px 0 #000}
.tag .dot{color:var(--cream-dim);margin-right:14px}
${f.css}
</style></head><body>
<canvas class="arena" aria-hidden="true"></canvas>
<div class="shade"></div>
<div class="copy">
  <span class="label">${LABEL}</span>
  <h1 class="q"><span>Name a</span><span>Royal Rumble</span><span>winner.</span></h1>
  <p class="follow"><span class="lead">Got one?</span> Now think of a <span class="hl">less obvious</span> winner.</p>
  <p class="rarer"><span>Rarer answers score more points.</span></p>
</div>
<div class="foot">${wordmark}<span class="tag"><span class="dot">·</span>Daily wrestling trivia</span></div>
<script>${js}</script>
</body></html>`.replace('<p class="rarer"><span>', `<p class="rarer"><span class="ladder" aria-hidden="true">${ladder}</span><span>`);
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const js = await bundle();
  const browser = await chromium.launch();
  for (const f of FORMATS) {
    const p = await browser.newPage({ viewport: { width: f.width, height: f.height }, deviceScaleFactor: 1 });
    await p.setContent(page(f, js));
    await p.evaluate('window.__name = (f) => f'); // tsx wraps named functions in __name() inside evaluate callbacks
    await p.evaluate(() => document.fonts.ready);
    const report = await p.evaluate(
      ({ anchor }) => {
        // Same integer pixel scale the game uses for a canvas this wide.
        const canvas = document.querySelector('canvas.arena') as HTMLCanvasElement;
        const scale = Math.max(2, Math.round(canvas.clientWidth / 260));
        (window as unknown as { JobberAd: { drawArena: (c: HTMLCanvasElement, s: number, o: object) => void } }).JobberAd.drawArena(canvas, scale, {
          anchor,
          crowd: 0.55,
          mascotX: 60, // the wrestler steps out of frame: the ring waits for the viewer's pick
        });
        // Fit the question so its longest line fills the column, up to the format's maximum size.
        const q = document.querySelector('.q') as HTMLElement;
        const max = parseFloat(getComputedStyle(q).getPropertyValue('--max'));
        const col = (document.querySelector('.copy') as HTMLElement).clientWidth - 8; // room for the shadow
        q.style.fontSize = '100px';
        const widest = Math.max(...[...q.querySelectorAll('span')].map((s) => s.getBoundingClientRect().width));
        q.style.fontSize = `${Math.min(max, Math.floor((100 * col) / widest))}px`;
        // Stories: the logo follows the copy instead of sitting on the reply-box edge.
        const foot = document.querySelector('.foot') as HTMLElement;
        if (getComputedStyle(foot).bottom === 'auto' || foot.style.top === '') {
          if (innerHeight > 1500) foot.style.top = `${Math.round((document.querySelector('.rarer') as HTMLElement).getBoundingClientRect().bottom + 44)}px`;
        }
        // Report anything that spills outside the canvas or the column, and the follow-up's line count.
        const out: string[] = [];
        const W = innerWidth;
        const H = innerHeight;
        for (const el of document.querySelectorAll('.copy > *, .foot > *')) {
          const r = el.getBoundingClientRect();
          if (r.left < 0 || r.right > W || r.top < 0 || r.bottom > H) out.push(`${el.className} outside canvas`);
        }
        const follow = document.querySelector('.follow') as HTMLElement;
        const lh = parseFloat(getComputedStyle(follow).lineHeight);
        const rect = (s: string) => (document.querySelector(s) as HTMLElement).getBoundingClientRect();
        return {
          scale,
          qSize: q.style.fontSize,
          followLines: Math.round(follow.getBoundingClientRect().height / lh),
          copyTop: Math.round(rect('.label').top),
          copyBottom: Math.round(rect('.rarer').bottom),
          footTop: Math.round(rect('.wordmark').top),
          footBottom: Math.round(Math.max(rect('.tag').bottom, rect('.wordmark').bottom)),
          problems: out,
        };
      },
      { anchor: ANCHOR[f.name] },
    );
    if (f.height === 1920 && (report.copyTop < STORY_SAFE.top || report.footBottom > STORY_SAFE.bottom)) report.problems.push('text outside the Stories safe zone');
    if (report.problems.length) throw new Error(`${f.name}: ${report.problems.join(', ')}`);
    const file = path.join(OUT, `${f.name}.png`);
    await p.screenshot({ path: file, type: 'png' });
    console.log(`${path.relative(process.cwd(), file)} ${f.width}x${f.height}`, JSON.stringify(report));
    await p.close();
  }
  await browser.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
