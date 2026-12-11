import { drawStamp, drawCoil, COIL_EDGE, type StampTone } from '../../world/decor';
import type { NavIconName } from '../../world/icons';
import { bufToCanvas } from '../../world/canvas';
import { cx } from '../ui';
import Sprite from './Sprite';

/** A perforated pixel stamp with an icon: the badge in a panel or popup corner. */
export function Stamp({ icon, tone = 'paper', scale = 2, tilt = 0, className }: { icon: NavIconName; tone?: StampTone; scale?: number; tilt?: number; className?: string }) {
  return (
    <Sprite
      buf={drawStamp(icon, tone)}
      scale={scale}
      className={cx('drop-shadow-[3px_3px_0_#0D0D14]', className)}
      style={tilt ? { transform: `rotate(${tilt}deg)` } : undefined}
    />
  );
}

let coilURL: string | null = null;
const COIL_SCALE = 3;

/**
 * Spiral binding along the top of a panel, turning it into a booklet. The
 * panel needs `relative` and room above it; the coils sit on its top border.
 */
export function Spiral({ className }: { className?: string }) {
  const coil = drawCoil();
  coilURL ??= bufToCanvas(coil).toDataURL();
  const w = coil.w * COIL_SCALE;
  const h = coil.h * COIL_SCALE;
  return (
    <div
      aria-hidden
      className={cx('absolute left-3 right-3 pointer-events-none', className)}
      style={{
        top: -COIL_EDGE * COIL_SCALE,
        height: h,
        backgroundImage: `url(${coilURL})`,
        backgroundSize: `${w}px ${h}px`,
        backgroundRepeat: 'space no-repeat',
        imageRendering: 'pixelated',
      }}
    />
  );
}
