/**
 * Spoiler-free result sharing: plain text (no emoji) and a 1080×1080 pixel-art card.
 * Shared by the site and the standalone demo, so it uses relative imports and no React.
 */
import { TIER_ICONS, runs, type IconMap } from '../art/icons';
import { BRAND, MAX_SCORE, TIER_BY_KEY, milestoneFor, type TierKey } from './config';
import { padShowNumber } from './time';

/** One match on the card. Use tier 'botch' (0 points) when nothing landed. */
export interface ShareMatch {
  tier: TierKey;
  points: number;
}

export interface ShareInput {
  /** e.g. "JOBBER #001" or "JOBBER Dark Match". */
  head: string;
  /** Short label printed on the image, e.g. "SHOW #001". */
  label: string;
  score: number;
  matches: ShareMatch[];
  url?: string;
  /** Challenge code so a friend can play the same seven questions. */
  code?: string;
}

/** A venue mid-sentence: "the Civic Arena", "Union Hall". */
export function venueInSentence(venue: string): string {
  return venue.startsWith('The ') ? `the ${venue.slice(4)}` : venue;
}

/** The invitation sent with a challenge link; the link itself is added by the share sheet or the copy. */
export function challengeText(score: number, showNumber: number): string {
  return `I scored ${score}/${MAX_SCORE} at ${venueInSentence(milestoneFor(score).venue)} on ${BRAND.name} #${padShowNumber(showNumber)}. Think you can beat me?`;
}

export interface HeadToHead {
  kind: 'win' | 'loss' | 'draw';
  margin: number;
  headline: string;
}

/** The verdict for the player who took the challenge. */
export function headToHead(mine: number, theirs: number): HeadToHead {
  const pts = (n: number) => `${n} point${n === 1 ? '' : 's'}`;
  const d = mine - theirs;
  if (d > 0) return { kind: 'win', margin: d, headline: `You won by ${pts(d)}` };
  if (d < 0) return { kind: 'loss', margin: -d, headline: `You were ${pts(-d)} short` };
  return { kind: 'draw', margin: 0, headline: 'Time-limit draw' };
}

export function shareTitle(score: number): string {
  return score === MAX_SCORE ? 'Perfect Show' : milestoneFor(score).rank;
}

export function shareText(s: ShareInput): string {
  const lines = s.matches.map((m, i) => `${i + 1}. ${TIER_BY_KEY[m.tier].pick}${m.points ? ` +${m.points}` : ''}`);
  return [
    `${s.head} · ${shareTitle(s.score)}`,
    `Score ${s.score}/${MAX_SCORE}`,
    '',
    ...lines,
    ...(s.code ? ['', `Think you can beat me? Challenge code: ${s.code}`] : []),
    ...(s.url ? ['', s.url] : []),
  ].join('\n');
}

/** Inline SVG for a pixel icon, for plain-HTML pages. */
export function iconSvg(map: IconMap, color: string, size: number): string {
  const rects = runs(map, (ch) => (ch === '.' ? undefined : color))
    .map((r) => `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="1" fill="${r.color}"${map[r.y][r.x] === 'o' ? ' fill-opacity="0.3"' : ''}/>`)
    .join('');
  return `<svg viewBox="0 0 ${map[0].length} ${map.length}" width="${size}" height="${size}" shape-rendering="crispEdges" aria-hidden="true">${rects}</svg>`;
}

export function tierIconMap(tier: TierKey): IconMap {
  return TIER_ICONS[TIER_BY_KEY[tier].icon];
}

/** Draws the share card onto a 1080×1080 canvas context. */
export function drawShareCard(g: CanvasRenderingContext2D, s: ShareInput, fonts: { display: string; pixel: string }) {
  const W = 1080;
  const display = `${fonts.display}, sans-serif`;
  const pixel = `${fonts.pixel}, monospace`;
  g.imageSmoothingEnabled = false;

  // Backdrop: ink with a faint halftone and red apron bars.
  g.fillStyle = '#14141A';
  g.fillRect(0, 0, W, W);
  g.fillStyle = 'rgba(243,235,221,0.035)';
  for (let y = 12, row = 0; y < W; y += 24, row++) for (let x = row % 2 ? 24 : 12; x < W; x += 24) g.fillRect(x, y, 4, 4);
  g.fillStyle = '#B52B38';
  g.fillRect(0, 0, W, 20);
  g.fillRect(0, W - 20, W, 20);

  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  g.fillStyle = '#F3EBDD';
  g.font = `italic 800 150px ${display}`;
  g.fillText('JOBBER', W / 2, 190);
  g.fillStyle = '#E3B95C';
  g.font = `32px ${pixel}`;
  g.fillText(s.label.toUpperCase(), W / 2, 250);

  // Rank banner with a hard drop shadow.
  g.fillStyle = '#000';
  g.fillRect(72, 302, 960, 170);
  g.fillStyle = '#B52B38';
  g.fillRect(60, 290, 960, 170);
  const rank = shareTitle(s.score).toUpperCase();
  let size = 110;
  do {
    g.font = `italic 800 ${size}px ${display}`;
    size -= 4;
  } while (g.measureText(rank).width > 880 && size > 40);
  g.fillStyle = '#F3EBDD';
  g.fillText(rank, W / 2, 412);

  // Score.
  g.font = `italic 800 150px ${display}`;
  const big = String(s.score);
  const bigW = g.measureText(big).width;
  g.font = `700 56px ${display}`;
  const small = ` / ${MAX_SCORE}`;
  const smallW = g.measureText(small).width;
  const sx = W / 2 - (bigW + smallW) / 2;
  g.textAlign = 'left';
  g.fillStyle = '#E3B95C';
  g.font = `italic 800 150px ${display}`;
  g.fillText(big, sx, 640);
  g.fillStyle = '#C9C1B2';
  g.font = `700 56px ${display}`;
  g.fillText(small, sx + bigW, 640);

  // One tile per match: tier colour + tier icon + points.
  const n = s.matches.length;
  const tile = 112;
  const gap = 22;
  const x0 = (W - (n * tile + (n - 1) * gap)) / 2;
  const y0 = 712;
  const cell = 8;
  g.textAlign = 'center';
  s.matches.forEach((m, i) => {
    const t = TIER_BY_KEY[m.tier];
    const x = x0 + i * (tile + gap);
    g.fillStyle = '#000';
    g.fillRect(x + 8, y0 + 8, tile, tile);
    g.fillRect(x, y0, tile, tile);
    g.fillStyle = t.color;
    g.fillRect(x + 6, y0 + 6, tile - 12, tile - 12);
    const map = tierIconMap(m.tier);
    const ix = x + (tile - map[0].length * cell) / 2;
    const iy = y0 + (tile - map.length * cell) / 2;
    for (const r of runs(map, (ch) => (ch === '.' ? undefined : t.ink))) {
      g.fillStyle = r.color;
      g.globalAlpha = map[r.y][r.x] === 'o' ? 0.3 : 1;
      g.fillRect(ix + r.x * cell, iy + r.y * cell, r.w * cell, cell);
      g.globalAlpha = 1;
    }
    g.fillStyle = '#C9C1B2';
    g.font = `28px ${pixel}`;
    g.fillText(m.points ? `+${m.points}` : '-', x + tile / 2, y0 + tile + 58);
  });

  if (s.code) {
    g.fillStyle = '#E3B95C';
    g.font = `30px ${pixel}`;
    g.fillText(`CHALLENGE CODE ${s.code}`, W / 2, 965);
  }
  g.fillStyle = '#C9C1B2';
  g.font = `700 44px ${display}`;
  g.fillText('EARN YOUR MAIN EVENT', W / 2, s.code ? 1022 : 1000);
}
