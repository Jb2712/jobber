/**
 * Geometry for the poster lettering (skew, extrusion depth, padded bounds), shared by the React
 * logo in components/brand/Wordmark.tsx and the plain-SVG monogram used for the site icons.
 */
import { MONOGRAM } from './wordmark-paths';

export const SKEW = -11;
const T = Math.tan((SKEW * Math.PI) / 180);
export const DEPTH = 7;

export interface Shape {
  d: string;
  bbox: { x1: number; y1: number; x2: number; y2: number };
}

export function viewBoxFor(shape: Shape, depth = DEPTH, pad = 6) {
  const { x1, y1, x2, y2 } = shape.bbox;
  const minX = x1 + T * y2 - pad;
  const maxX = x2 + T * y1 + depth * 0.9 + pad;
  const minY = y1 - pad;
  const maxY = y2 + depth + pad;
  return { minX, minY, w: maxX - minX, h: maxY - minY };
}

/** The square monogram's frame: centred on the letter with room for the red apron band. */
export function monogramFrame() {
  const vb = viewBoxFor(MONOGRAM);
  const size = Math.max(vb.w, vb.h) + 18;
  const cx = vb.minX + vb.w / 2;
  const cy = vb.minY + vb.h / 2;
  return { x: cx - size / 2, y: cy - size / 2, size };
}

const INK = '#14141A';
const RED = '#B52B38';
const CREAM = '#F3EBDD';
const f = (n: number) => Number(n.toFixed(2));

/**
 * The header's "J" monogram as a standalone SVG document, in fixed colours (no CSS variables), for the
 * browser-tab and home-screen icons. Same layers as <Monogram />: keyline, red extrusion, cream face.
 */
export function monogramSvg(): string {
  const { x, y, size } = monogramFrame();
  const steps = Array.from({ length: DEPTH }, (_, i) => i + 1);
  const at = (i: number) => `translate(${f(i * 0.9)} ${i})`;
  const layers = [
    ...[0, ...steps].map((i) => `<use href="#j" transform="${at(i)}" fill="${INK}" stroke="${INK}" stroke-width="9" stroke-linejoin="round"/>`),
    ...steps.map((i) => `<use href="#j" transform="${at(i)}" fill="${RED}"/>`),
    `<use href="#j" transform="${at(DEPTH)}" fill="none" stroke="${INK}" stroke-opacity="0.35" stroke-width="1.2"/>`,
    `<use href="#j" fill="${CREAM}" stroke="${INK}" stroke-width="3.2" stroke-linejoin="round" paint-order="stroke"/>`,
  ].join('');
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${f(x)} ${f(y)} ${f(size)} ${f(size)}">` +
    `<defs><path id="j" d="${MONOGRAM.d}"/></defs>` +
    `<rect x="${f(x)}" y="${f(y)}" width="${f(size)}" height="${f(size)}" fill="${INK}"/>` +
    `<rect x="${f(x)}" y="${f(y + size - size * 0.12)}" width="${f(size)}" height="${f(size * 0.12)}" fill="${RED}"/>` +
    `<g transform="skewX(${SKEW})">${layers}</g>` +
    `</svg>`
  );
}
