/**
 * The FocusForest mark: a stopwatch whose face is a night sky, with a little
 * floating island and a lit tree inside, and a lime progress ring for the
 * focus timer running around it. Timer + forest, readable at 32px.
 *
 * Drawn on a 32x32 grid with the world's palette and light rules (one light
 * from the upper left, hard ramp steps, a white glint only where light hits
 * hardest, a 1px ink outline), so the logo and the game look like one thing.
 */
import { Buf, C, cleanOrphans, outline } from './art.ts';

export const LOGO_SIZE = 32;

/** How far round the track the timer has run (12 o'clock, clockwise). */
const PROGRESS = 0.7;

/** Round light from the upper left for a disc: -1 lit … 1 shade. */
const sideLight = (dx: number, dy: number, r: number) => (dx + dy) / (Math.SQRT2 * r);

export function drawLogo(): Buf {
  const S = LOGO_SIZE;
  const b = new Buf(S, S);
  const cx = 16;
  const cy = 18;
  const R = 13.5; // case, outer edge
  const CASE = 2.2; // case thickness
  const TRACK = 1.8; // progress track thickness

  // crown and stem on top, a side button at 1:30
  b.rect(13, 0, 6, 2, C.PAPER);
  b.rect(13, 0, 2, 2, C.WHITE);
  b.rect(18, 0, 1, 2, C.PAPER3);
  b.rect(14, 2, 4, 2, C.PAPER2);
  b.rect(17, 2, 1, 2, C.PAPER3);
  b.rect(25, 4, 2, 2, C.PAPER2);
  b.set(25, 4, C.PAPER);
  b.rect(26, 6, 1, 1, C.PAPER3);

  const head = PROGRESS * 2 * Math.PI;
  const hx = cx + Math.sin(head) * (R - CASE - 0.6 - TRACK / 2);
  const hy = cy - Math.cos(head) * (R - CASE - 0.6 - TRACK / 2);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const dx = x + 0.5 - cx;
      const dy = y + 0.5 - cy;
      const d = Math.hypot(dx, dy);
      if (d > R) continue;
      const lit = sideLight(dx, dy, d || 1);
      let c: number;
      if (d > R - CASE) {
        // porcelain case: hard steps around the disc, white where the light hits
        c = lit < -0.8 ? C.WHITE : lit < 0.1 ? C.PAPER : lit < 0.75 ? C.PAPER2 : C.PAPER3;
      } else if (d > R - CASE - 0.6) {
        c = C.INK;
      } else if (d > R - CASE - 0.6 - TRACK) {
        const a = (Math.atan2(dx, -dy) / (2 * Math.PI) + 1) % 1;
        c = a <= PROGRESS ? (lit < -0.3 ? C.LIMEL : lit > 0.5 ? C.LIMED : C.LIME) : C.COBD;
      } else {
        // night face, a touch lighter toward the light
        c = d > R - CASE - TRACK - 1.3 ? C.COBDD : lit < -0.5 && d > 5 ? C.COBD : C.COBDD;
      }
      b.set(x, y, c);
    }
  // the timer's hand: a bright knob where the track ends
  b.set(Math.floor(hx), Math.floor(hy), C.WHITE);

  // stars
  for (const [x, y] of [[10, 11], [22, 10], [9, 18]]) b.set(x, y, C.COBL);
  b.set(20, 8, C.WHITE);

  // floating island: an iso lime top, a paper cliff under its front edges
  // (lit left, shaded right), tapering to a point
  const iy = 20.5;
  const bottom = new Map<number, number>();
  for (let y = -2; y <= 2; y++)
    for (let x = -6; x <= 5; x++) {
      if (Math.abs(x + 0.5) / 6.2 + Math.abs(y) / 2.6 > 1) continue;
      const px = cx + x;
      const py = Math.floor(iy + y);
      b.set(px, py, y > 0 && x >= 1 ? C.LIMED : y < 0 && x < -1 ? C.LIMEL : C.LIME);
      bottom.set(px, Math.max(bottom.get(px) ?? 0, py));
    }
  for (const [px, py] of bottom) {
    const left = px < cx;
    const depth = 3 - Math.floor(Math.abs(px + 0.5 - cx) / 2.4);
    for (let k = 1; k <= depth; k++) b.set(px, py + k, k === 1 ? (left ? C.PAPER : C.PAPER2) : left ? C.PAPER2 : C.PAPER3);
  }

  // tree: a short trunk, then a round crown lit as a sphere
  b.rect(15, 17, 2, 3, C.PAPER2);
  b.set(15, 17, C.PAPER);
  b.set(15, 18, C.PAPER);
  const tx = 16;
  const ty = 13.2;
  const tr = 4.8;
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const nx = (x + 0.5 - tx) / tr;
      const ny = (y + 0.5 - ty) / (tr * 0.92);
      const r2 = nx * nx + ny * ny;
      if (r2 > 1) continue;
      const l = -0.62 * nx - 0.68 * ny + 0.4 * Math.sqrt(1 - r2);
      b.set(x, y, l > 0.6 ? C.LIMEL : l > 0.15 ? C.LIME : l > -0.3 ? C.LIMED : C.TEAL);
    }
  b.set(14, 10, C.WHITE);
  for (const [x, y] of [[18, 12], [13, 15]]) b.set(x, y, C.PAPER);

  cleanOrphans(b, [C.WHITE, C.PAPER, C.COBL, C.PAPER3]);
  // no single-pixel nubs on the silhouette: a pixel with one filled
  // neighbour on the outer edge would grow a spike of outline
  for (let pass = 0; pass < 2; pass++)
    for (let y = 4; y < S; y++)
      for (let x = 0; x < S; x++) {
        if (!b.get(x, y)) continue;
        const n = [b.get(x - 1, y), b.get(x + 1, y), b.get(x, y - 1), b.get(x, y + 1)].filter(Boolean).length;
        if (n <= 1) b.set(x, y, 0);
      }
  outline(b);
  return b;
}
