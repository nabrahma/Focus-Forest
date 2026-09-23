import type { ReactNode } from 'react';

interface Props {
  /** 0 → 1, how much of the phase has elapsed. */
  elapsed: number;
  size: number;
  color?: string;
  children?: ReactNode;
  /** Dots marking sessions in the current set. */
  ticks?: { total: number; done: number };
}

const INK = '#1E1E1C';

/**
 * The countdown dial: a chunky ink-outlined ring (like a retro volume knob)
 * with the remaining time drawn clockwise from 12 o'clock, plus a head dot.
 */
export default function TimerRing({ elapsed, size, color = '#A8D5D3', children, ticks }: Props) {
  const band = Math.max(12, size * 0.05);
  const r = size / 2 - band / 2 - 8;
  const c = 2 * Math.PI * r;
  const remaining = Math.max(0, Math.min(1, 1 - elapsed));
  const angle = remaining * 2 * Math.PI - Math.PI / 2;
  const hx = size / 2 + Math.cos(angle) * r;
  const hy = size / 2 + Math.sin(angle) * r;
  const m = size / 2;

  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="absolute inset-0" aria-hidden style={{ overflow: 'visible' }}>
        {/* Hard shadow + face */}
        <circle cx={m + 5} cy={m + 5} r={r + band / 2 + 1.5} fill={INK} />
        <circle cx={m} cy={m} r={r + band / 2 + 1.5} fill="#FCF8F0" stroke={INK} strokeWidth={2.5} />
        {/* Track */}
        <circle cx={m} cy={m} r={r} fill="none" stroke="#EDE3CF" strokeWidth={band} />
        {/* Minute ticks */}
        {Array.from({ length: 60 }, (_, i) => {
          const a = (i / 60) * Math.PI * 2;
          const r1 = r - band / 2 - 6;
          const r2 = r1 - (i % 5 === 0 ? 8 : 4);
          return <line key={i} x1={m + Math.cos(a) * r1} y1={m + Math.sin(a) * r1} x2={m + Math.cos(a) * r2} y2={m + Math.sin(a) * r2} stroke={INK} strokeOpacity={i % 5 === 0 ? 0.55 : 0.22} strokeWidth={i % 5 === 0 ? 2 : 1.4} strokeLinecap="round" />;
        })}
        {/* Remaining */}
        <circle
          cx={m}
          cy={m}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={band}
          strokeDasharray={c}
          strokeDashoffset={c * (1 - remaining)}
          transform={`rotate(-90 ${m} ${m})`}
          style={{ transition: 'stroke-dashoffset 0.35s linear, stroke 0.4s ease' }}
        />
        <circle cx={m} cy={m} r={r + band / 2} fill="none" stroke={INK} strokeWidth={2.5} />
        <circle cx={m} cy={m} r={r - band / 2} fill="none" stroke={INK} strokeWidth={2.5} />
        {remaining > 0 && remaining < 1 && (
          <circle cx={hx} cy={hy} r={band * 0.72} fill="#FCF8F0" stroke={INK} strokeWidth={2.5} style={{ transition: 'cx 0.35s linear, cy 0.35s linear' }} />
        )}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">{children}</div>
      {ticks && (
        <div className="absolute left-1/2 -translate-x-1/2 flex gap-1.5" style={{ bottom: size * 0.2 }} aria-label={`Session ${Math.min(ticks.done + 1, ticks.total)} of ${ticks.total}`}>
          {Array.from({ length: ticks.total }, (_, i) => (
            <span
              key={i}
              className="w-2.5 h-2.5 rounded-full border-2 border-ink transition-colors"
              style={{ background: i < ticks.done ? color : i === ticks.done ? '#EDE3CF' : 'transparent' }}
            />
          ))}
        </div>
      )}
    </div>
  );
}
