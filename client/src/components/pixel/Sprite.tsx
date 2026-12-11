import type { CSSProperties } from 'react';
import type { Buf } from '../../world/art';
import { bufToCanvas } from '../../world/canvas';
import { cx } from '../ui';

const urls = new WeakMap<Buf, string>();

/** A palette sprite as an <img>, at a whole-number scale so pixels stay square. */
export default function Sprite({ buf, scale = 2, className, alt = '', style }: { buf: Buf; scale?: number; className?: string; alt?: string; style?: CSSProperties }) {
  let url = urls.get(buf);
  if (!url) {
    url = bufToCanvas(buf).toDataURL();
    urls.set(buf, url);
  }
  return (
    <img
      src={url}
      alt={alt}
      aria-hidden={alt ? undefined : true}
      width={buf.w * scale}
      height={buf.h * scale}
      draggable={false}
      className={cx('pixel select-none shrink-0', className)}
      style={{ width: buf.w * scale, height: buf.h * scale, ...style }}
    />
  );
}
