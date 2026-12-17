import { useEffect, useRef, useState } from 'react';
import { type MioFace, drawMioPortrait } from '../world/art';
import { bufToCanvas } from '../world/canvas';
import { cx } from '../components/ui';

const urls = new Map<string, string>();
function portraitURL(face: MioFace, blink: boolean, night: boolean) {
  const k = `${face}:${blink}:${night}`;
  let u = urls.get(k);
  if (!u) {
    u = bufToCanvas(drawMioPortrait(face, blink), night).toDataURL();
    urls.set(k, u);
  }
  return u;
}

/** Mio's bust, blinking every few seconds. Whole-number scale of 56px. */
export default function MioPortrait({ face = 'smile', scale = 2, className, talking }: { face?: MioFace; scale?: number; className?: string; talking?: boolean }) {
  const [blink, setBlink] = useState(false);
  const [bob, setBob] = useState(0);
  const t = useRef<number | undefined>(undefined);
  useEffect(() => {
    const loop = () => {
      t.current = window.setTimeout(() => {
        setBlink(true);
        window.setTimeout(() => setBlink(false), 130);
        loop();
      }, 2600 + Math.random() * 2400);
    };
    loop();
    return () => window.clearTimeout(t.current);
  }, []);
  useEffect(() => {
    if (!talking) return setBob(0);
    const id = window.setInterval(() => setBob(b => (b ? 0 : 1)), 180);
    return () => window.clearInterval(id);
  }, [talking]);
  const size = 56 * scale;
  return (
    <img
      src={portraitURL(face, blink && face !== 'joy', false)}
      alt="Mio"
      width={size}
      height={size}
      draggable={false}
      className={cx('pixel select-none', className)}
      style={{ width: size, height: size, transform: `translateY(${-bob * scale}px)` }}
    />
  );
}
