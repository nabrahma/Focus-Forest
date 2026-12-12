/**
 * Pixel props that turn plain panels into things: a stamp, a booklet's spiral,
 * masking tape, a binder clip, screws, a speech tail, a shop awning, bunting.
 * All are palette sprites from world/decor, drawn at whole-number scales so
 * their pixels line up with the 3px panel borders.
 */
import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { flipX, type Buf } from '../../world/art';
import { AWNING_H, COIL_EDGE, drawAwning, drawPin, type PinTone, drawBunting, drawClip, drawCoil, drawScrew, drawStamp, drawTail, drawTape, type StampTone } from '../../world/decor';
import type { NavIconName } from '../../world/icons';
import { bufToCanvas } from '../../world/canvas';
import { useIsMobile } from '../../hooks/useIsMobile';
import Sprite from './Sprite';

const join = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(' ');

/** A perforated pixel stamp with an icon: the badge in a panel or popup corner. Half size on phones. */
export function Stamp({ icon, tone = 'paper', scale, tilt = 0, className }: { icon: NavIconName; tone?: StampTone; scale?: number; tilt?: number; className?: string }) {
  const mobile = useIsMobile();
  return (
    <Sprite
      buf={drawStamp(icon, tone)}
      scale={scale ?? (mobile ? 1 : 2)}
      className={join(mobile ? 'drop-shadow-[2px_2px_0_#0D0D14]' : 'drop-shadow-[3px_3px_0_#0D0D14]', className)}
      // at 1x a tilt only smears the pixels
      style={tilt && !mobile ? { transform: `rotate(${tilt}deg)` } : undefined}
    />
  );
}

const urls = new WeakMap<Buf, string>();
const urlOf = (b: Buf) => {
  let u = urls.get(b);
  if (!u) urls.set(b, (u = bufToCanvas(b).toDataURL()));
  return u;
};
const S = 3;

/**
 * Spiral binding along the top of a panel, turning it into a booklet. The
 * panel needs `relative` and room above it; the coils sit on its top border.
 */
export function Spiral({ className }: { className?: string }) {
  const coil = drawCoil();
  return (
    <div
      aria-hidden
      className={join('absolute left-3 right-3 pointer-events-none', className)}
      style={{
        top: -COIL_EDGE * S,
        height: coil.h * S,
        backgroundImage: `url(${urlOf(coil)})`,
        backgroundSize: `${coil.w * S}px ${coil.h * S}px`,
        backgroundRepeat: 'space no-repeat',
        imageRendering: 'pixelated',
      }}
    />
  );
}

/** Pin an absolutely placed sprite. */
function Prop({ buf, scale = S, style, className }: { buf: Buf; scale?: number; style: CSSProperties; className?: string }) {
  return (
    <img
      src={urlOf(buf)}
      alt=""
      aria-hidden
      draggable={false}
      className={join('pixel absolute pointer-events-none select-none z-[2]', className)}
      style={{ width: buf.w * scale, height: buf.h * scale, ...style }}
    />
  );
}

let tapeR: Buf | null = null;
/** Masking tape over the top corners: the panel is taped onto the page. */
export function Tape({ corners = 'both', className }: { corners?: 'both' | 'left' | 'right'; className?: string }) {
  const t = drawTape();
  tapeR ??= flipX(t);
  const mobile = useIsMobile();
  const scale = mobile ? 2 : S;
  const out = mobile ? -10 : -15;
  return (
    <>
      {corners !== 'right' && <Prop buf={t} scale={scale} className={className} style={{ left: out, top: out }} />}
      {corners !== 'left' && <Prop buf={tapeR} scale={scale} className={className} style={{ right: out, top: out }} />}
    </>
  );
}

/** A binder clip on the top edge, centred: a clipboard. */
export function Clip({ className }: { className?: string }) {
  return <Prop buf={drawClip()} className={className} style={{ left: '50%', top: -27, transform: 'translateX(-50%)' }} />;
}

/** Four screw heads in the corners: a control panel. */
export function Screws() {
  const b = drawScrew();
  const at: CSSProperties[] = [
    { left: 5, top: 5 },
    { right: 5, top: 5 },
    { left: 5, bottom: 5 },
    { right: 5, bottom: 5 },
  ];
  return (
    <>
      {at.map((st, i) => (
        <Prop key={i} buf={b} scale={2} style={st} />
      ))}
    </>
  );
}

/** A speech-bubble tail on the left edge, pointing at the speaker. */
export function Tail({ bottom = 20 }: { bottom?: number }) {
  const b = drawTail();
  return <Prop buf={b} style={{ left: -(b.w - 1) * S - 3, bottom }} />;
}

/** Measure an element's width in art pixels. */
function useArtWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(Math.floor(el.clientWidth / S)));
    ro.observe(el);
    setW(Math.floor(el.clientWidth / S));
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

/** A striped shop awning over the panel's top edge. Leave ~30px above the panel. */
export function Awning() {
  const [ref, w] = useArtWidth();
  return (
    <div ref={ref} aria-hidden className="absolute -left-[3px] -right-[3px] pointer-events-none z-[2]" style={{ top: -(AWNING_H - 4) * S }}>
      {w > 8 && <img src={urlOf(drawAwning(w))} alt="" className="pixel block" style={{ width: w * S, height: AWNING_H * S }} />}
    </div>
  );
}

/** Party flags strung across the inside top of a panel. */
export function Bunting() {
  const [ref, w] = useArtWidth();
  return (
    <div ref={ref} aria-hidden className="absolute left-0 right-0 top-0 pointer-events-none">
      {w > 20 && <img src={urlOf(drawBunting(w))} alt="" className="pixel block" style={{ width: w * S, height: drawBunting(w).h * S }} />}
    </div>
  );
}

/** A pushpin through the top edge, centred: a note pinned to a board. */
export function Pin({ tone = 'lime' }: { tone?: PinTone }) {
  return <Prop buf={drawPin(tone)} scale={2} style={{ left: '50%', top: -14, transform: 'translateX(-50%)' }} />;
}
