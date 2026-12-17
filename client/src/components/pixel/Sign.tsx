import type { ReactNode } from 'react';
import { Band, cx } from '../ui';
import type { NavIconName } from '../../world/icons';
import type { StampTone } from '../../world/decor';
import { Stamp, Tape } from './Decor';

/**
 * The title sign taped over a map: a name, a stamp and one line under it.
 * Phones get a compact one, centred, so the map stays the star.
 */
export default function Sign({ title, icon, tone, className, children }: { title: string; icon: NavIconName; tone?: StampTone; className?: string; children: ReactNode }) {
  return (
    <div className={cx('ff-sign', className)}>
      <div className="ff-panel relative pointer-events-auto">
        <Tape />
        <div className="flex items-center md:items-start justify-between gap-4 md:gap-6 px-4 pt-2 pb-1.5 md:pt-4 md:pb-2">
          <div className="ff-title text-[22px]! md:text-[40px]!">{title}</div>
          <Stamp icon={icon} tone={tone} tilt={4} className="md:-mt-0.5 md:-mb-1" />
        </div>
        <Band className="text-[13px]! md:text-[18px]! px-3! md:px-5! py-1! md:py-2! gap-2! md:gap-3!">
          <span className="line-clamp-2 wrap-break-word">{children}</span>
        </Band>
      </div>
    </div>
  );
}
