/**
 * TreeGlyph — a tiny flat tree for dense grids (calendar cells, week strips,
 * history rows) where the full isometric Tree would be unreadable.
 *
 * Cell colour carries the stage, the glyph shape confirms it, and a gold ring
 * or gold fill carries the glow — so a day can be read at a glance.
 */

export interface DayLike {
  stage: number;
  glowLevel?: number;
  isBare?: boolean;
  totalSessions?: number;
}

// Background per stage: cream → pale sage → field green → deep leaf.
export const STAGE_BG = ['#EFE6D3', '#DCE6C4', '#B6CF8C', '#7FA85C', '#4E7F3E'] as const;
const GLYPH_FG = ['#9B6B45', '#4E7F3E', '#35602A', '#FCF8F0', '#FCF8F0'] as const;
const GOLD = '#EAB43E';

export function dayState(d?: DayLike | null): 'empty' | 'bare' | 'grown' {
  if (!d) return 'empty';
  if (d.isBare) return 'bare';
  if ((d.totalSessions ?? 0) > 0 || d.stage > 0) return 'grown';
  return 'empty';
}

export function Glyph({ stage, color }: { stage: number; color: string }) {
  switch (Math.max(0, Math.min(4, stage))) {
    case 0:
      return <ellipse cx="12" cy="15" rx="2.6" ry="3.2" fill={color} />;
    case 1:
      return (
        <g fill={color}>
          <rect x="11.2" y="11" width="1.6" height="8" rx="0.8" />
          <path d="M12 12 C 8 12, 6.5 9.5, 6.5 7.5 C 9.5 7.5, 12 9, 12 12 Z" />
          <path d="M12 11 C 16 11, 17.5 8, 17.5 6 C 14 6, 12 8, 12 11 Z" />
        </g>
      );
    case 2:
      return (
        <g fill={color}>
          <rect x="11.2" y="9" width="1.6" height="11" rx="0.8" />
          <path d="M12 13 C 8 13, 6 10.5, 6 8.5 C 9 8.5, 12 10, 12 13 Z" />
          <path d="M12 12 C 16 12, 18 9.5, 18 7.5 C 15 7.5, 12 9, 12 12 Z" />
          <path d="M12 9 C 10 7.5, 10.2 5, 12 3.5 C 13.8 5, 14 7.5, 12 9 Z" />
        </g>
      );
    case 3:
      return (
        <g fill={color}>
          <rect x="10.9" y="13" width="2.2" height="7.5" rx="1" />
          <path d="M12 3 L18 10 L15.5 10 L19 15 L5 15 L8.5 10 L6 10 Z" />
        </g>
      );
    default:
      return (
        <g fill={color}>
          <rect x="10.8" y="15" width="2.4" height="6" rx="1" />
          <circle cx="12" cy="8.5" r="5.2" />
          <circle cx="7.2" cy="12" r="4" />
          <circle cx="16.8" cy="12" r="4" />
          <circle cx="12" cy="13" r="4.4" />
        </g>
      );
  }
}

interface TreeGlyphProps {
  day?: DayLike | null;
  size?: number;
  /** Future days render as an outlined placeholder. */
  future?: boolean;
  today?: boolean;
  className?: string;
}

/** A square calendar cell: coloured by stage, gold-ringed by glow. */
export default function TreeGlyph({ day, size = 28, future, today, className }: TreeGlyphProps) {
  const state = future ? 'empty' : dayState(day);
  const stage = day?.stage ?? 0;
  const glow = day?.glowLevel ?? 0;

  const bg = state === 'bare' ? '#C99868' : state === 'grown' ? STAGE_BG[stage] : 'transparent';
  const fg = glow >= 4 ? GOLD : GLYPH_FG[stage];
  const ring = state === 'grown' && glow >= 1;

  return (
    <span
      className={className}
      style={{
        width: size,
        height: size,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: bg,
        borderRadius: Math.max(3, size * 0.2),
        border:
          state === 'empty'
            ? `1.5px dashed rgba(30,30,28,${future ? 0.2 : 0.32})`
            : today
            ? '2.5px solid #1E1E1C'
            : '1.5px solid #1E1E1C',
        boxShadow: ring ? `inset 0 0 0 ${glow >= 3 ? 2.5 : 1.5}px ${GOLD}` : undefined,
        position: 'relative',
        flexShrink: 0,
      }}
    >
      {state === 'grown' && (
        <svg viewBox="0 0 24 24" width={size * 0.78} height={size * 0.78} aria-hidden>
          <Glyph stage={stage} color={fg} />
        </svg>
      )}
      {state === 'bare' && (
        <svg viewBox="0 0 24 24" width={size * 0.7} height={size * 0.7} aria-hidden>
          <path d="M4 13 l4 -2 l3 3 l4 -4 l5 2" stroke="#1E1E1C" strokeWidth="1.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )}
      {today && state !== 'empty' && (
        <span style={{ position: 'absolute', top: -4, right: -4, width: 8, height: 8, background: '#EE7B4E', border: '1.5px solid #1E1E1C', borderRadius: 999 }} />
      )}
    </span>
  );
}
