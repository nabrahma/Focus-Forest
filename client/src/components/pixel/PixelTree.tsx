import { useMemo } from 'react';
import { TREE_H, TREE_W, drawTree, quantizeGrowth, type Species } from '../../world/art';
import { bufToCanvas } from '../../world/canvas';
import { cx } from '../ui';

/**
 * A single tree sprite, drawn by the same code as the island
 * (src/world/art.ts) and shown at a whole-number scale so every art pixel
 * stays a crisp square.
 */
const urls = new Map<string, string>();

export function treeURL(o: { stage: number; glow?: number; withered?: boolean; species?: Species; seed?: number; growth?: number }) {
  const g = o.growth === undefined ? '' : quantizeGrowth(o.growth);
  const k = `${o.species ?? 'oak'}:${o.stage}:${o.glow ?? 0}:${o.withered ? 1 : 0}:${o.seed ?? 3}:${g}`;
  let u = urls.get(k);
  if (!u) {
    u = bufToCanvas(drawTree({ species: o.species ?? 'oak', stage: o.stage, glow: o.glow, withered: o.withered, seed: o.seed ?? 3, growth: o.growth })).toDataURL();
    urls.set(k, u);
  }
  return u;
}

interface Props {
  stage: number;
  glow?: number;
  withered?: boolean;
  species?: Species;
  /** Continuous growth 0–4 (as in the grove), instead of the whole stage. */
  growth?: number;
  /** Shape seed; pass the island's (hashStr(date) % 997) to draw the same tree. */
  seed?: number;
  /** Whole-number multiple of the 48×60 sprite. */
  scale?: number;
  /** Gentle idle bob. */
  animated?: boolean;
  /** Change this to replay the "pop" growth animation. */
  growKey?: string | number;
  className?: string;
  alt?: string;
}

export default function PixelTree({ stage, glow = 0, withered, species = 'oak', growth, seed, scale = 3, animated = true, growKey, className, alt }: Props) {
  const s = Math.max(0, Math.min(4, Math.floor(stage)));
  const src = useMemo(() => treeURL({ stage: s, glow, withered, species, growth, seed }), [s, glow, withered, species, growth, seed]);
  return (
    <img
      key={growKey}
      src={src}
      alt={alt ?? ''}
      width={TREE_W * scale}
      height={TREE_H * scale}
      draggable={false}
      className={cx('pixel block select-none shrink-0', growKey !== undefined && 'ff-pop', animated && !withered && s >= 2 && 'ff-bob', className)}
      style={{ width: TREE_W * scale, height: TREE_H * scale, transformOrigin: '50% 90%' }}
    />
  );
}

const crops = new Map<string, { url: string; w: number; h: number }>();

/** A tree cropped to its pixels, for dense grids (1 art pixel per CSS pixel by default). */
export function MiniTree({ stage, glow = 0, withered, species = 'oak', scale = 1, className }: { stage: number; glow?: number; withered?: boolean; species?: Species; scale?: number; className?: string }) {
  const s = Math.max(0, Math.min(4, Math.floor(stage)));
  const k = `${species}:${s}:${glow}:${withered ? 1 : 0}`;
  let c = crops.get(k);
  if (!c) {
    const b = drawTree({ species, stage: s, glow, withered, seed: 3 });
    let x0 = b.w, y0 = b.h, x1 = 0, y1 = 0;
    for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) if (b.get(x, y)) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    const full = bufToCanvas(b);
    const cv = document.createElement('canvas');
    cv.width = x1 - x0 + 1;
    cv.height = y1 - y0 + 1;
    cv.getContext('2d')!.drawImage(full, -x0, -y0);
    c = { url: cv.toDataURL(), w: cv.width, h: cv.height };
    crops.set(k, c);
  }
  return <img src={c.url} alt="" width={c.w * scale} height={c.h * scale} className={cx('pixel inline-block', className)} style={{ width: c.w * scale, height: c.h * scale }} />;
}
