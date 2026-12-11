/**
 * Bridge to pixelfx (src/vendor/pixelfx, MIT): plays its effects into a small
 * pixel frame that the world renderer draws at the same pixel scale as the art.
 *
 *  - level-up: a pillar of light around today's tree when it reaches a new
 *    stage, spelling the stage name ("SAPLING!"), with the tree itself as the
 *    "actor" so the shimmer runs over its leaves.
 *  - collect-burst: a ring of sparkles for each growth step.
 *
 * Every effect is recoloured to the app's palette, so they sit in the world
 * instead of on top of it.
 */
import { clearFrame, composite, createFrame, createFx } from '../vendor/pixelfx/core/fx.js';
import * as levelUp from '../vendor/pixelfx/fx/ui/level-up.js';
import * as collectBurst from '../vendor/pixelfx/fx/pickups/collect-burst.js';
import { type Buf, PAL_DAY, PAL_NIGHT } from './art';

type Fx = ReturnType<typeof createFx>;

// Ramps built from the app palette, dark → bright.
const LIME_RAMP = ['#0B1666', '#11795C', '#36B537', '#84EE3E', '#D7FBA3', '#EEEDE3', '#FFFFFF', '#FFFFFF'];
const COBALT_RAMP = ['#0B1666', '#1529B0', '#2244F2', '#8096FF', '#D7FBA3', '#EEEDE3', '#FFFFFF', '#FFFFFF'];

/** pixelfx actor from a sprite: mask + colours, feet at (0, 0). */
export function actorFromSprite(b: Buf, night = false) {
  const pal = (night ? PAL_NIGHT : PAL_DAY).map(h => {
    const v = parseInt(h.slice(1, 7), 16);
    return (255 << 24) | ((v & 255) << 16) | (((v >> 8) & 255) << 8) | ((v >> 16) & 255);
  });
  let x0 = b.w, y0 = b.h, x1 = -1, y1 = -1;
  for (let y = 0; y < b.h; y++)
    for (let x = 0; x < b.w; x++)
      if (b.px[y * b.w + x]) {
        x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
      }
  if (x1 < 0) { x0 = y0 = 0; x1 = y1 = 0; }
  const w = x1 - x0 + 1;
  const h = y1 - y0 + 1;
  const data = new Uint8Array(w * h);
  const pixels = new Uint32Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const c = b.px[(y + y0) * b.w + (x + x0)];
      if (!c) continue;
      data[y * w + x] = 1;
      pixels[y * w + x] = pal[c] >>> 0;
    }
  const ax = x0 - b.ax;
  const ay = y0 - b.ay;
  return { mask: { w, h, data }, pixels, x: ax, y: ay, w, h, k: 2, head: [0, ay], chest: [0, Math.round(ay + h * 0.4)] };
}

interface Playing {
  fx: Fx;
  layer: 'back' | 'front';
}

/** One pixel frame covering a world-space box; effects play inside it. */
export class Vfx {
  readonly frame: ReturnType<typeof createFrame>;
  readonly canvas: HTMLCanvasElement;
  /** World pixel of the frame's top-left. */
  x0: number;
  y0: number;
  private img: ImageData;
  private ctx: CanvasRenderingContext2D;
  private playing: Playing[] = [];

  constructor(x0: number, y0: number, w: number, h: number) {
    this.x0 = x0;
    this.y0 = y0;
    this.frame = createFrame(w, h);
    this.canvas = document.createElement('canvas');
    this.canvas.width = w;
    this.canvas.height = h;
    this.ctx = this.canvas.getContext('2d')!;
    this.img = this.ctx.createImageData(w, h);
  }

  get busy() {
    return this.playing.length > 0;
  }

  /** Stage-up: a pillar of light round the tree spelling the stage name. */
  levelUp(wx: number, wy: number, text: string, tree: Buf, night: boolean) {
    const fx = createFx(levelUp, {
      x: wx - this.x0,
      y: wy - this.y0,
      text,
      palette: LIME_RAMP,
      actor: actorFromSprite(tree, night),
      seed: Math.floor(Math.random() * 1000),
      light: 0.6,
    });
    this.playing.push({ fx, layer: 'front' });
  }

  /** Growth step: a quick sparkle ring at the crown. */
  burst(wx: number, wy: number) {
    const fx = createFx(collectBurst, { x: wx - this.x0, y: wy - this.y0, palette: COBALT_RAMP, seed: Math.floor(Math.random() * 1000), light: 0.45 });
    this.playing.push({ fx, layer: 'front' });
  }

  update(dt: number) {
    for (const p of this.playing) p.fx.update(dt);
    this.playing = this.playing.filter(p => !p.fx.done());
  }

  /** Composite everything into the canvas; returns it (or null if nothing to draw). */
  render(layer: 'back' | 'front'): HTMLCanvasElement | null {
    const list = this.playing.filter(p => p.layer === layer);
    if (!list.length) return null;
    clearFrame(this.frame);
    for (const p of list) p.fx.draw(this.frame);
    composite(this.frame, this.img.data, null, 1);
    this.ctx.putImageData(this.img, 0, 0);
    return this.canvas;
  }
}
