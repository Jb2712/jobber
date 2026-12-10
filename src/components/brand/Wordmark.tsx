import { WORDMARK, MONOGRAM } from '@/art/wordmark-paths';
import { DEPTH, SKEW, monogramFrame, viewBoxFor, type Shape } from '@/art/lettering';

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
  const { x, y, size } = monogramFrame();
  return (
    <svg className={className} viewBox={`${x} ${y} ${size} ${size}`} role="img" aria-label={title} xmlns="http://www.w3.org/2000/svg">
      <title>{title}</title>
      {background && (
        <>
          <rect x={x} y={y} width={size} height={size} fill="var(--ink, #14141A)" />
          <rect x={x} y={y + size - size * 0.12} width={size} height={size * 0.12} fill="var(--red, #B52B38)" />
        </>
      )}
      <Lettering shape={MONOGRAM} />
    </svg>
  );
}
