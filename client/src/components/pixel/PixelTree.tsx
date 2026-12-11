import { cx } from '../ui';

/**
 * Pixel-art tree sprite (64×64 source, from tools/pixel/generate.mjs).
 *
 * Always drawn at a whole-number scale with nearest-neighbour sampling, so
 * every art pixel stays a crisp square. Fractional scales would drop or double
 * pixels unevenly — callers pick `scale`, never an arbitrary pixel width.
 */
export const SPRITE = 64;

export function spriteFor(stage: number, glow = 0, withered = false) {
  const s = Math.max(0, Math.min(4, Math.floor(stage)));
  if (withered) return s >= 3 ? '/sprites/tree-withered.png' : '/sprites/tree-withered-small.png';
  // Golden canopy once most of the day's sessions finished their task.
  if (s >= 1 && glow >= 3) return `/sprites/tree-${s}-gold.png`;
  return `/sprites/tree-${s}.png`;
}

/** Largest whole-number scale whose sprite fits in `px`. */
export function fitScale(px: number, min = 1) {
  return Math.max(min, Math.floor(px / SPRITE));
}

interface Props {
  stage: number;
  glow?: number;
  withered?: boolean;
  /** Whole-number multiple of 64px. */
  scale?: number;
  /** Gentle idle motion. */
  animated?: boolean;
  /** Change this to replay the "pop" growth animation. */
  growKey?: string | number;
  className?: string;
  alt?: string;
}

export default function PixelTree({ stage, glow = 0, withered, scale = 3, animated = true, growKey, className, alt }: Props) {
  const size = SPRITE * scale;
  const s = Math.max(0, Math.min(4, Math.floor(stage)));
  const halo = !withered && s >= 1 && glow > 0;

  return (
    <div className={cx('relative inline-block shrink-0', className)} style={{ width: size, height: size }}>
      {halo && (
        // Stepped radial glow: hard-edged rings, like a dithered light pool.
        <div
          aria-hidden
          className="absolute inset-0 ff-glow pointer-events-none"
          style={{
            // Screen blend: the light adds to whatever is behind (dark page or
            // mint card) instead of tinting it olive.
            mixBlendMode: 'screen',
            background: `radial-gradient(circle at 50% ${s >= 3 ? 46 : 62}%, rgba(251,255,134,${0.06 + glow * 0.05}) 0 ${18 + glow * 4}%, rgba(251,255,134,${0.03 + glow * 0.03}) ${18 + glow * 4}% ${30 + glow * 4}%, transparent ${30 + glow * 4}%)`,
          }}
        />
      )}
      <img
        key={growKey}
        src={spriteFor(s, glow, withered)}
        alt={alt ?? ''}
        width={size}
        height={size}
        draggable={false}
        className={cx('pixel relative block select-none', growKey !== undefined && 'ff-pop', animated && !withered && s >= 2 && 'ff-bob')}
        style={{ width: size, height: size, transformOrigin: '50% 90%' }}
      />
      {halo && glow >= 2 && animated && <Twinkles scale={scale} count={glow >= 4 ? 4 : 2} />}
    </div>
  );
}

const TWINKLE_SPOTS = [
  [18, 22],
  [80, 30],
  [70, 12],
  [26, 50],
];

/** Square pixel sparkles that fade in and out around a glowing tree. */
function Twinkles({ scale, count }: { scale: number; count: number }) {
  return (
    <>
      {TWINKLE_SPOTS.slice(0, count).map(([x, y], i) => (
        <span
          key={i}
          aria-hidden
          className="absolute ff-twinkle bg-gold-soft"
          style={{ left: `${x}%`, top: `${y}%`, width: scale * 2, height: scale * 2, animationDelay: `${i * 0.6}s` }}
        />
      ))}
    </>
  );
}
