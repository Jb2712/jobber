/**
 * Link-preview images (Open Graph, 1200×630), drawn with next/og in the site's own type and belt art.
 * Fonts are the .woff builds of the site's fonts (Satori can't read woff2), copied into assets/og.
 */
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ImageResponse } from 'next/og';
import { BELT_MAP, BELT_PALETTES, beltColor, runs } from '@/art/icons';
import { BRAND, MAX_SCORE, milestoneIndex } from '@/game/config';

export const OG_SIZE = { width: 1200, height: 630 };

const C = { ink: '#14141A', ink3: '#23232D', red: '#B52B38', gold: '#E3B95C', cream: '#F3EBDD', creamDim: '#C9C1B2', muted: '#9A9284' };

type Font = { name: string; data: Buffer; weight: 700 | 800 | 400; style: 'normal' };
let fonts: Promise<Font[]> | null = null;
function loadFonts(): Promise<Font[]> {
  const file = (f: string) => readFile(join(process.cwd(), 'assets/og', f));
  fonts ??= Promise.all([file('barlow-condensed-800.woff'), file('barlow-condensed-700.woff'), file('silkscreen-400.woff')]).then(([b8, b7, px]) => [
    { name: 'Barlow', data: b8, weight: 800, style: 'normal' },
    { name: 'Barlow', data: b7, weight: 700, style: 'normal' },
    { name: 'Pixel', data: px, weight: 400, style: 'normal' },
  ]);
  return fonts;
}

const BELTS = ['jobber', 'undercard', 'midcarder', 'main-eventer', 'world-champion'] as const;

function beltSrc(score: number | null): string {
  const tier = score === null ? 'world-champion' : score === MAX_SCORE ? 'hall-of-famer' : BELTS[milestoneIndex(score)];
  const pal = BELT_PALETTES[tier] ?? BELT_PALETTES['world-champion'];
  const rects = runs(BELT_MAP, beltColor(pal))
    .map((r) => `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="1" fill="${r.color}"/>`)
    .join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${BELT_MAP[0].length} ${BELT_MAP.length}" shape-rendering="crispEdges">${rects}</svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
}

export interface OgCard {
  /** Top-right pixel label, e.g. "SHOW #001". */
  label: string;
  /** Small line above the big number or headline. */
  eyebrow: string;
  /** The score being challenged; omitted for the site-wide card. */
  score?: number;
  /** Line under the score/headline. */
  sub: string;
  /** Red slab at the bottom. */
  invite: string;
}

export async function ogImage(card: OgCard): Promise<ImageResponse> {
  const beltW = 360;
  const beltH = Math.round((beltW * BELT_MAP.length) / BELT_MAP[0].length);
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', background: C.ink, color: C.cream, fontFamily: 'Barlow' }}>
        <div style={{ height: 18, background: C.red, display: 'flex' }} />
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '34px 60px 0' }}>
          <div style={{ fontSize: 104, fontWeight: 800, letterSpacing: 2, lineHeight: 1 }}>{BRAND.name}</div>
          <div style={{ fontFamily: 'Pixel', fontSize: 34, color: C.gold }}>{card.label}</div>
        </div>
        <div style={{ display: 'flex', flex: 1, alignItems: 'center', justifyContent: 'space-between', padding: '0 60px' }}>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <div style={{ fontFamily: 'Pixel', fontSize: 30, color: C.creamDim }}>{card.eyebrow}</div>
            {card.score !== undefined ? (
              <div style={{ display: 'flex', alignItems: 'baseline', lineHeight: 1 }}>
                <span style={{ fontSize: 190, fontWeight: 800, color: C.gold }}>{card.score}</span>
                <span style={{ fontSize: 80, fontWeight: 800, color: C.creamDim }}>/{MAX_SCORE}</span>
              </div>
            ) : (
              <div style={{ fontSize: 110, fontWeight: 800, color: C.gold, lineHeight: 1.05, textTransform: 'uppercase' }}>{BRAND.tagline}</div>
            )}
            <div style={{ fontSize: 46, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1.5 }}>{card.sub}</div>
          </div>
          <img src={beltSrc(card.score ?? null)} width={beltW} height={beltH} alt="" />
        </div>
        <div style={{ display: 'flex', padding: '0 60px 44px' }}>
          <div
            style={{
              display: 'flex',
              background: C.red,
              border: '6px solid #000',
              boxShadow: '8px 8px 0 #000',
              padding: '10px 28px',
              fontSize: 58,
              fontWeight: 800,
              textTransform: 'uppercase',
              letterSpacing: 1,
            }}
          >
            {card.invite}
          </div>
        </div>
      </div>
    ),
    { ...OG_SIZE, fonts: await loadFonts() },
  );
}
