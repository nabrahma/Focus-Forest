import { useMemo } from 'react';
import Tree, { TREE_BASE } from './Tree';
import { addDays, mondayOf } from '../../lib/forest';
import type { DailyTree } from '../../types';

const { GX, GY, VIEW_W } = TREE_BASE;
const INK = '#1E1E1C';

function rnd(i: number) {
  const v = Math.sin(i * 91.17 + 3.1) * 43758.5453;
  return v - Math.floor(v);
}

// Hedge along the top of the field.
const HEDGE = (() => {
  let d = 'M-1500 190 L-1500 150';
  let x = -1500;
  let i = 0;
  while (x < 2500) {
    const w = 18 + rnd(i) * 22;
    const nx = x + w;
    d += ` Q${x + w / 2} ${150 - 14 - rnd(i + 40) * 14} ${nx} ${150 - rnd(i + 80) * 4}`;
    x = nx;
    i++;
  }
  return d + ' L2500 190 Z';
})();

/**
 * ForestField — the lifetime forest as a riso orchard in perspective. Rows are
 * weeks (oldest at the back), columns are weekdays; every plot is a real day
 * with the tree it earned. Bare days stay bare; days before you joined are
 * left out.
 */
export default function ForestField({ trees, today, weeks = 12, since }: { trees: DailyTree[]; today: string; weeks?: number; since?: string }) {
  const byDate = useMemo(() => new Map(trees.map(t => [t.date, t])), [trees]);
  const start = addDays(mondayOf(today), -(weeks - 1) * 7);

  const plots = useMemo(() => {
    const out: { date: string; x: number; y: number; s: number; key: number }[] = [];
    for (let r = 0; r < weeks; r++) {
      const t = weeks === 1 ? 1 : r / (weeks - 1);
      const y = 178 + Math.pow(t, 1.25) * 380;
      const s = 0.36 + 0.64 * t;
      const rowW = 500 + 440 * t;
      for (let c = 0; c < 7; c++) {
        const date = addDays(start, r * 7 + c);
        if (date > today) continue;
        if (since && date < since) continue;
        const x = 500 - rowW / 2 + (c + 0.5) * (rowW / 7) + (rnd(r * 7 + c) - 0.5) * 16 * s;
        out.push({ date, x, y, s, key: r * 7 + c });
      }
    }
    return out;
  }, [start, weeks, today, since]);

  const stripes = useMemo(
    () => Array.from({ length: 30 }, (_, i) => -2300 + i * 190).map(bx => `M${500 + (bx - 500) * 0.3} 160 L${bx} 640`),
    []
  );

  return (
    <svg viewBox="0 70 1000 570" preserveAspectRatio="xMidYMax meet" style={{ width: '100%', height: '100%', overflow: 'visible' }} role="img" aria-label={`Your forest over the last ${weeks} weeks`}>
      <defs>
        <clipPath id="ff-field-clip">
          <path d="M-1500 172 C -300 158, 250 146, 500 146 S 1300 158, 2500 172 L2500 700 L-1500 700 Z" />
        </clipPath>
      </defs>
      <path d={HEDGE} fill="#EE7B4E" />
      <path d="M-1500 172 C -300 158, 250 146, 500 146 S 1300 158, 2500 172 L2500 700 L-1500 700 Z" fill="#9DB36E" />
      <g clipPath="url(#ff-field-clip)">
        {stripes.map((d, i) => (
          <path key={i} d={d} stroke="#EFE7CB" strokeWidth={6} opacity={0.75} />
        ))}
        {[260, 360, 480].map((y, i) => (
          <path key={`h${i}`} d={`M-1500 ${y + 10} C -300 ${y}, 250 ${y - 12}, 500 ${y - 12} S 1300 ${y}, 2500 ${y + 10}`} stroke="#86A05A" strokeWidth={3 + i} fill="none" opacity={0.6} />
        ))}
      </g>

      {plots.map(({ date, x, y, s, key }) => {
        const t = byDate.get(date);
        const grown = (t?.totalSessions ?? 0) > 0 || (t?.stage ?? 0) > 0;
        if (t?.isBare) {
          return (
            <g key={date} transform={`translate(${x} ${y}) scale(${s})`}>
              <ellipse rx={30} ry={9} fill="#C99868" stroke={INK} strokeWidth={2.2} />
              <path d="M-14 -1 l7 3 l6 -4 l8 4" stroke={INK} strokeWidth={1.6} fill="none" strokeLinecap="round" />
            </g>
          );
        }
        if (!grown) {
          return date === today ? (
            <Tree key={date} x={x - GX * ((150 * s) / VIEW_W)} y={y - GY * ((150 * s) / VIEW_W)} size={150 * s} stage={0} tile={false} animated={false} />
          ) : (
            <ellipse key={date} cx={x} cy={y} rx={20 * s} ry={6 * s} fill="#86A05A" opacity={0.7} />
          );
        }
        const w = 150 * s;
        const k = w / VIEW_W;
        return (
          <Tree
            key={date}
            x={x - GX * k}
            y={y - GY * k}
            size={w}
            stage={t!.stage}
            glow={t!.glowLevel}
            tile={false}
            // Only the golden trees keep moving — a field full of motion is noise.
            animated={t!.glowLevel >= 4}
            swayDelay={-(key % 9) * 0.5}
          />
        );
      })}
    </svg>
  );
}
