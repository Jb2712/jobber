import { TIER_ICONS, UI_ICONS, BADGES, BELT_MAP, BELT_PALETTES, ICON_COLORS, runs, beltColor } from '@/art/icons';
import { TIER_BY_KEY, type TierKey } from '@/game/config';

/** `ghost`: pixels with this character are drawn at 30% opacity (e.g. the unfilled bars of a meter). */
function Svg({ map, color, size, label, className, ghost }: { map: string[]; color: (ch: string) => string | undefined; size: number; label?: string; className?: string; ghost?: string }) {
  const w = map[0].length;
  const h = map.length;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width={(size * w) / Math.max(w, h)} height={(size * h) / Math.max(w, h)} shapeRendering="crispEdges" className={className} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      {runs(map, color).map((r, i) => (
        <rect key={i} x={r.x} y={r.y} width={r.w} height={1} fill={r.color} fillOpacity={ghost && map[r.y][r.x] === ghost ? 0.3 : undefined} />
      ))}
    </svg>
  );
}

export type UiIconName = keyof typeof UI_ICONS;
export function Icon({ name, size = 18, label, className }: { name: string; size?: number; label?: string; className?: string }) {
  const map = UI_ICONS[name];
  if (!map) return null;
  return <Svg map={map} size={size} label={label} className={className} color={(ch) => (ch === 'x' ? 'currentColor' : undefined)} />;
}

export function TierIcon({ tier, size = 14 }: { tier: TierKey; size?: number }) {
  return <Svg map={TIER_ICONS[TIER_BY_KEY[tier].icon]} size={size} ghost="o" color={(ch) => (ch === 'x' || ch === 'o' ? 'currentColor' : undefined)} />;
}

/** Tier chip: colour + icon + text, never colour alone. */
export function TierChip({ tier, points, compact = false }: { tier: TierKey; points?: number; compact?: boolean }) {
  const t = TIER_BY_KEY[tier];
  return (
    <span className="inline-flex items-center gap-1.5 border-2 border-black px-2 py-0.5 font-display text-sm font-bold uppercase tracking-wider" style={{ background: t.color, color: t.ink }}>
      <TierIcon tier={tier} size={12} />
      {!compact && <span>{t.name}</span>}
      {points !== undefined && <span className="tabular-nums">+{points}</span>}
    </span>
  );
}

export function Badge({ art, size = 48, locked = false, label }: { art: string; size?: number; locked?: boolean; label?: string }) {
  const map = BADGES[art];
  if (!map) return null;
  return <Svg map={map} size={size} label={label} className={locked ? 'opacity-30 grayscale' : ''} color={(ch) => ICON_COLORS[ch]} />;
}

export function Belt({ tier = 'world-champion', size = 160, label }: { tier?: string; size?: number; label?: string }) {
  const pal = BELT_PALETTES[tier] ?? BELT_PALETTES['world-champion'];
  return <Svg map={BELT_MAP} size={size} label={label} color={beltColor(pal)} />;
}
