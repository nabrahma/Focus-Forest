import Tree, { Mound, TREE_BASE } from './Tree';

/**
 * WeekForest — the weekly forest (PRD 3.7/3.8): seven plots on a hillside,
 * Monday → Sunday, each with the tree that day earned at its real size and
 * glow. Missed days are bare soil. Wind rolls through as a wave (each tree's
 * sway is phase-shifted by its position) and tapping a plot selects that day.
 *
 * Group mode plants one small tree per member who studied that day, each with
 * an initial badge so members can spot their own contribution.
 *
 * `layout="grid"` stacks the week 4 + 3 for narrow screens.
 */

export interface ForestMember {
  userId: string;
  name: string;
  stage: number;
  glowLevel: number;
  isMe?: boolean;
}

export interface ForestDay {
  date: string;
  stage: number;
  glowLevel: number;
  isBare: boolean;
  totalSessions: number;
  members?: ForestMember[];
}

interface WeekForestProps {
  days: ForestDay[];
  today: string;
  mode?: 'solo' | 'group';
  layout?: 'row' | 'grid';
  selectedDate?: string | null;
  onSelect?: (day: ForestDay) => void;
  className?: string;
}

const { GX, GY, VIEW_W, VIEW_H } = TREE_BASE;
const INK = '#1E1E1C';
const DAY_NAMES = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];

// Where member trees stand on a plot (in tree units, relative to the plot's ground point).
const MEMBER_SLOTS: [number, number][] = [
  [0, -14], [-44, -4], [44, -4], [-22, 10], [22, 10],
];

function initials(name: string) {
  return name.split(/\s+/).map(p => p[0]).join('').slice(0, 2).toUpperCase();
}

interface Plot { cx: number; base: number; w: number }

function plots(layout: 'row' | 'grid'): { list: Plot[]; viewBox: string } {
  if (layout === 'row') {
    // One staggered row: odd days sit a little further back.
    return {
      list: Array.from({ length: 7 }, (_, i) => ({ cx: 90 + i * 136, base: i % 2 ? 342 : 388, w: 150 })),
      viewBox: '0 170 1000 280',
    };
  }
  return {
    list: Array.from({ length: 7 }, (_, i) => {
      const row = i < 4 ? 0 : 1;
      const col = row === 0 ? i : i - 4;
      return { cx: row === 0 ? 125 + col * 250 : 250 + col * 250, base: row === 0 ? 330 : 610, w: 215 };
    }),
    viewBox: '0 80 1000 590',
  };
}

function hedge(y: number) {
  let d = `M-1500 ${y + 12} L-1500 ${y}`;
  for (let x = -1500, i = 0; x < 2500; i++) {
    const w = 22 + ((i * 37) % 17);
    d += ` Q${x + w / 2} ${y - 12 - ((i * 53) % 9)} ${x + w} ${y}`;
    x += w;
  }
  return d + ` L2500 ${y + 12} Z`;
}

/** A striped riso field for a row of plots to stand on. */
function Hill({ top, bottom, tone, withHedge }: { top: number; bottom: number; tone: string; withHedge?: boolean }) {
  return (
    <g aria-hidden>
      {withHedge && <path d={hedge(top + 4)} fill="#EE7B4E" />}
      <path d={`M-1500 ${top + 30} C -400 ${top + 12}, 250 ${top - 8}, 500 ${top - 8} S 1400 ${top + 12}, 2500 ${top + 30} L2500 ${bottom} L-1500 ${bottom} Z`} fill={tone} />
      {[34, 74, 118].map((dy, i) => (
        <path key={i} d={`M-1500 ${top + dy + 24} C -300 ${top + dy + 8}, 250 ${top + dy - 6}, 500 ${top + dy - 6} S 1300 ${top + dy + 8}, 2500 ${top + dy + 24}`} stroke="#EFE7CB" strokeWidth={4} fill="none" opacity={0.8} />
      ))}
    </g>
  );
}

export default function WeekForest({ days, today, mode = 'solo', layout = 'row', selectedDate, onSelect, className }: WeekForestProps) {
  const { list, viewBox } = plots(layout);
  // Paint back to front so nearer plots overlap farther ones.
  const order = list.map((p, i) => ({ ...p, i })).sort((a, b) => a.base - b.base);

  return (
    <svg viewBox={viewBox} className={className} role="group" aria-label="Weekly forest" style={{ overflow: 'visible', width: '100%', height: '100%' }}>
      {layout === 'row' ? (
        <Hill top={292} bottom={480} tone="#9DB36E" withHedge />
      ) : (
        <>
          <Hill top={282} bottom={700} tone="#8FA862" withHedge />
          <Hill top={560} bottom={700} tone="#9DB36E" />
        </>
      )}
      {order.map(({ cx, base, w, i }) => {
        const d = days[i];
        if (!d) return null;
        const k = w / VIEW_W;
        const x = cx - GX * k;
        const y = base - GY * k;
        const future = d.date > today;
        const isToday = d.date === today;
        const selected = selectedDate === d.date;
        const empty = !d.isBare && d.totalSessions === 0 && d.stage === 0;
        const members = [...(d.members ?? [])].slice(0, 5);
        const labelY = base + 34 * k;

        return (
          <g
            key={d.date}
            onClick={() => onSelect?.(d)}
            style={{ cursor: onSelect ? 'pointer' : undefined, opacity: future ? 0.55 : 1 }}
            role={onSelect ? 'button' : undefined}
            aria-label={`${DAY_NAMES[i]} ${d.date}`}
          >
            {mode === 'solo' || d.isBare || members.length === 0 ? (
              <Tree
                x={x}
                y={y}
                size={w}
                stage={empty ? 0 : d.stage}
                glow={d.glowLevel}
                bare={d.isBare}
                swayDelay={-i * 0.45}
                animated={!future}
                // Today's plot shows the planted seed; other empty plots are plain field.
                empty={empty && !isToday}
                title={`${DAY_NAMES[i]} — ${d.isBare ? 'bare soil' : empty ? 'nothing planted' : `stage ${d.stage}`}`}
              />
            ) : (
              <g>
                <svg x={x} y={y} width={w} height={VIEW_H * k} viewBox={`0 0 ${VIEW_W} ${VIEW_H}`} style={{ overflow: 'visible' }}>
                  <Mound />
                </svg>
                {members.map((m, j) => {
                  const [sx, sy] = MEMBER_SLOTS[j];
                  const tw = w * 0.52;
                  const tk = tw / VIEW_W;
                  const gx = cx + sx * k;
                  const gy = base + sy * k;
                  return (
                    <g key={m.userId}>
                      <Tree x={gx - GX * tk} y={gy - GY * tk} size={tw} stage={Math.max(1, m.stage)} glow={m.glowLevel} tile={false} swayDelay={-i * 0.45 - j * 0.2} />
                      <g transform={`translate(${gx + 14 * k} ${gy - 4 * k})`}>
                        <circle r={10} fill={m.isMe ? '#EE7B4E' : '#FCF8F0'} stroke={INK} strokeWidth={2} />
                        <text textAnchor="middle" dy="3.6" fontSize="9" fontWeight={700} fontFamily="Space Mono, monospace" fill={INK}>
                          {initials(m.name)}
                        </text>
                      </g>
                    </g>
                  );
                })}
              </g>
            )}

            {/* Selection / today marker hovering over the plot */}
            {(selected || isToday) && (
              <g transform={`translate(${cx} ${base - 196 * k})`}>
                <path d="M-9 -14 L9 -14 L0 -2 Z" fill={selected ? INK : '#EE7B4E'} stroke={INK} strokeWidth={2} strokeLinejoin="round" className="ff-bob" />
              </g>
            )}

            {/* Day sign */}
            <g transform={`translate(${cx} ${labelY})`} style={{ pointerEvents: 'none' }}>
              <rect x={-34} y={-12} width={68} height={24} rx={7} fill={isToday ? '#A8D5D3' : '#FCF8F0'} stroke={INK} strokeWidth={2.2} />
              <text textAnchor="middle" dy="4.5" fontSize={12.5} fontWeight={700} fontFamily="Space Mono, monospace" fill={INK}>
                {DAY_NAMES[i]} {Number(d.date.slice(8))}
              </text>
            </g>
          </g>
        );
      })}

      {/* Wind: gust strokes drifting through the trees */}
      {[0, 1, 2].map(i => (
        <g key={i} className="ff-gust" style={{ ['--gust-delay' as string]: `${i * 2.3}s`, ['--gust-duration' as string]: '7s' }}>
          <path
            d={`M${140 + i * 260} ${layout === 'row' ? 220 + i * 30 : 140 + i * 150} q 40 -14 80 0 t 80 0`}
            stroke={INK}
            strokeOpacity={0.3}
            strokeWidth={3}
            fill="none"
            strokeLinecap="round"
          />
        </g>
      ))}
    </svg>
  );
}
