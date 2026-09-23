import { motion } from 'framer-motion';
import { useMemo, type CSSProperties } from 'react';

const INK = '#1E1E1C';

/** A single leaf, ink-outlined like the rest of the art. */
export function LeafShape({ size = 28, color = '#6F9E4E', vein = '#35602A', outline = true }: { size?: number; color?: string; vein?: string; outline?: boolean }) {
  return (
    <svg width={size} height={size * 0.72} viewBox="0 0 40 29" aria-hidden style={{ overflow: 'visible' }}>
      <path d="M2 16 C 8 3, 26 -2, 38 6 C 32 22, 14 30, 2 16 Z" fill={color} stroke={outline ? INK : 'none'} strokeWidth={2.4} strokeLinejoin="round" />
      <path d="M6 16 C 16 13, 26 9, 34 7" stroke={vein} strokeWidth="2" strokeLinecap="round" fill="none" />
    </svg>
  );
}

const LEAF_COLORS = ['#6F9E4E', '#A6C877', '#EE7B4E', '#EAB43E'];

/**
 * FallingLeaves — slow, drifting leaves for hero and zen backdrops.
 * Positions are deterministic so the layout is stable between renders.
 */
export function FallingLeaves({ count = 14, className = '', palette = LEAF_COLORS }: { count?: number; className?: string; palette?: string[] }) {
  const leaves = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => {
        const r = (n: number) => {
          const v = Math.sin((i + 1) * 91.7 + n * 17.3) * 10000;
          return v - Math.floor(v);
        };
        return {
          left: `${Math.round(r(1) * 100)}%`,
          size: 16 + Math.round(r(2) * 16),
          duration: 14 + r(3) * 14,
          delay: -r(4) * 28,
          drift: `${Math.round((r(5) - 0.5) * 160)}px`,
          color: palette[i % palette.length],
        };
      }),
    [count, palette]
  );
  return (
    <div className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`} aria-hidden>
      {leaves.map((l, i) => (
        <div
          key={i}
          className="ff-leaf-fall absolute top-0"
          style={{
            left: l.left,
            ['--fall-duration' as string]: `${l.duration}s`,
            ['--fall-delay' as string]: `${l.delay}s`,
            ['--fall-drift' as string]: l.drift,
          }}
        >
          <LeafShape size={l.size} color={l.color} vein={INK} />
        </div>
      ))}
    </div>
  );
}

/**
 * LeafBurst — a one-shot celebration: leaves and sparks burst outward from the
 * centre. Mount it (with a new `key`) each time you want it to fire.
 */
export function LeafBurst({ golden = false, count = 18 }: { golden?: boolean; count?: number }) {
  const bits = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => {
        const angle = (i / count) * Math.PI * 2 + (i % 3) * 0.2;
        const dist = 110 + (i % 5) * 26;
        return {
          x: Math.cos(angle) * dist,
          y: Math.sin(angle) * dist * 0.75 - 30,
          rot: (i % 2 ? 1 : -1) * (160 + i * 23),
          spark: i % 3 === 0,
          delay: (i % 4) * 0.03,
          color: golden ? (i % 2 ? '#EAB43E' : '#F7DA7C') : LEAF_COLORS[i % 3],
        };
      }),
    [count, golden]
  );
  return (
    <div className="pointer-events-none absolute inset-0 flex items-center justify-center z-10" aria-hidden>
      {bits.map((b, i) => (
        <motion.div
          key={i}
          className="absolute"
          initial={{ x: 0, y: 0, scale: 0.2, opacity: 1, rotate: 0 }}
          animate={{ x: b.x, y: [0, b.y, b.y + 70], scale: [0.2, 1, 0.8], opacity: [1, 1, 0], rotate: b.rot }}
          transition={{ duration: 1.5, ease: [0.22, 1, 0.36, 1], delay: b.delay, times: [0, 0.55, 1] }}
        >
          {b.spark ? (
            <svg width="16" height="16" viewBox="0 0 10 10" style={{ overflow: 'visible' }}>
              <path d="M5 0 Q5.9 4.1 10 5 Q5.9 5.9 5 10 Q4.1 5.9 0 5 Q4.1 4.1 5 0Z" fill="#F7DA7C" stroke={INK} strokeWidth={0.8} />
            </svg>
          ) : (
            <LeafShape size={22} color={b.color} vein={INK} />
          )}
        </motion.div>
      ))}
    </div>
  );
}

/** A riso cloud: flat cream, bumpy top, optional ink outline. */
export function Cloud({ width = 140, className = '', style, outline = false, color = '#F7F0E3' }: { width?: number; className?: string; style?: CSSProperties; outline?: boolean; color?: string }) {
  return (
    <svg width={width} height={width * 0.42} viewBox="0 0 140 58" className={className} style={style} aria-hidden>
      <path
        d="M14 52 C 2 52, 2 38, 14 36 C 12 24, 28 18, 38 26 C 42 10, 66 4, 78 18 C 88 8, 110 12, 110 28 C 124 24, 136 36, 128 46 C 134 52, 128 54, 120 52 Z"
        fill={color}
        stroke={outline ? INK : 'none'}
        strokeWidth={2.5}
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** A handful of clouds drifting across the nearest positioned ancestor. */
export function DriftingClouds({ outline = false, top = '6%', count = 3 }: { outline?: boolean; top?: string; count?: number }) {
  const clouds = [
    { w: 150, y: 0, dur: 80, delay: -10 },
    { w: 100, y: 60, dur: 110, delay: -60 },
    { w: 80, y: 120, dur: 95, delay: -35 },
    { w: 120, y: 30, dur: 130, delay: -95 },
  ].slice(0, count);
  return (
    <div className="pointer-events-none absolute inset-x-0" style={{ top }} aria-hidden>
      {clouds.map((c, i) => (
        <Cloud
          key={i}
          width={c.w}
          outline={outline}
          className="ff-drift absolute"
          style={{ top: c.y, ['--drift-duration' as string]: `${c.dur}s`, ['--drift-delay' as string]: `${c.delay}s` } as CSSProperties}
        />
      ))}
    </div>
  );
}
