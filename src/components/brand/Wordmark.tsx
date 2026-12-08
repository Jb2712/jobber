import { WORDMARK, MONOGRAM } from '@/art/wordmark-paths';

const SKEW = -11;
const T = Math.tan((SKEW * Math.PI) / 180);
const DEPTH = 7;

interface Shape {
  d: string;
  bbox: { x1: number; y1: number; x2: number; y2: number };
}

/** Builds the layered poster lettering: outer outline → red block extrusion → cream face with charcoal keyline. */
function Lettering({ shape, face = 'var(--cream, #F3EBDD)', extrude = 'var(--red, #B52B38)', ink = 'var(--ink, #14141A)', depth = DEPTH }: { shape: Shape; face?: string; extrude?: string; ink?: string; depth?: number }) {
  const steps = Array.from({ length: depth }, (_, i) => i + 1);
  return (
    <g transform={`skewX(${SKEW})`}>
      {/* outer keyline around everything */}
      {[0, ...steps].map((i) => (
        <path key={`o${i}`} d={shape.d} transform={`translate(${i * 0.9} ${i})`} fill={ink} stroke={ink} strokeWidth={9} strokeLinejoin="round" />
      ))}
      {/* block extrusion */}
      {steps.map((i) => (
        <path key={`e${i}`} d={shape.d} transform={`translate(${i * 0.9} ${i})`} fill={extrude} />
      ))}
      {/* shade line on the extrusion for depth */}
      <path d={shape.d} transform={`translate(${depth * 0.9} ${depth})`} fill="none" stroke={ink} strokeOpacity={0.35} strokeWidth={1.2} />
      {/* face */}
      <path d={shape.d} fill={face} stroke={ink} strokeWidth={3.2} strokeLinejoin="round" paintOrder="stroke" />
    </g>
  );
}

function viewBoxFor(shape: Shape, depth = DEPTH, pad = 6) {
  const { x1, y1, x2, y2 } = shape.bbox;
  const minX = x1 + T * y2 - pad;
  const maxX = x2 + T * y1 + depth * 0.9 + pad;
  const minY = y1 - pad;
  const maxY = y2 + depth + pad;
  return { minX, minY, w: maxX - minX, h: maxY - minY };
}

export function Wordmark({ className, title = 'JOBBER', tagline = false }: { className?: string; title?: string; tagline?: boolean }) {
  const vb = viewBoxFor(WORDMARK);
  const bannerH = tagline ? 30 : 0;
  return (
    <svg
      className={className}
      viewBox={`${vb.minX.toFixed(1)} ${vb.minY.toFixed(1)} ${vb.w.toFixed(1)} ${(vb.h + bannerH).toFixed(1)}`}
      role="img"
      aria-label={title}
      xmlns="http://www.w3.org/2000/svg"
    >
      <title>{title}</title>
      <Lettering shape={WORDMARK} />
      {tagline && (
        <g transform={`translate(0 ${vb.minY + vb.h - 2})`}>
          <path
            d={`M ${vb.minX + 30} 2 L ${vb.minX + vb.w - 16} 2 L ${vb.minX + vb.w - 22} 26 L ${vb.minX + 24} 26 Z`}
            fill="var(--red, #B52B38)"
            stroke="var(--ink, #14141A)"
            strokeWidth={3}
            strokeLinejoin="round"
          />
          <text
            x={vb.minX + vb.w / 2 + 2}
            y={20.5}
            textAnchor="middle"
            fill="var(--cream, #F3EBDD)"
            style={{ font: '800 italic 17px var(--font-display, "Barlow Condensed"), sans-serif', letterSpacing: '3.2px' }}
          >
            ★ EARN YOUR MAIN EVENT ★
          </text>
        </g>
      )}
    </svg>
  );
}

/** Square "J" mark: favicon, app icon, profile picture. */
export function Monogram({ className, background = true, title = 'JOBBER' }: { className?: string; background?: boolean; title?: string }) {
  const vb = viewBoxFor(MONOGRAM);
  const size = Math.max(vb.w, vb.h) + 18;
  const cx = vb.minX + vb.w / 2;
  const cy = vb.minY + vb.h / 2;
  return (
    <svg className={className} viewBox={`${cx - size / 2} ${cy - size / 2} ${size} ${size}`} role="img" aria-label={title} xmlns="http://www.w3.org/2000/svg">
      <title>{title}</title>
      {background && (
        <>
          <rect x={cx - size / 2} y={cy - size / 2} width={size} height={size} fill="var(--ink, #14141A)" />
          <rect x={cx - size / 2} y={cy + size / 2 - size * 0.12} width={size} height={size * 0.12} fill="var(--red, #B52B38)" />
        </>
      )}
      <Lettering shape={MONOGRAM} />
    </svg>
  );
}
