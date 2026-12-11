/**
 * A tiny isometric modeller for props: describe a thing as boxes, slopes and
 * pyramids in world units, and it is projected onto the island's 2:1 grid and
 * filled pixel by pixel, so every edge has the same stair-step as the tiles.
 *
 * World axes: +X runs down-right on screen, +Y down-left, +Z up. 1 unit = 1px
 * along X or Y (a 32x16 tile is 16x16 units). The light comes from the upper
 * left, so for any solid the top face is brightest, the left face (+Y facing)
 * is lit and the right face (+X facing) is in shade. Every face colour
 * callback gets the pixel's own world position, so surface detail (planks,
 * shingles, windows) is written in the object's space, never the screen's.
 *
 * Pure TypeScript with erasable syntax only (Node imports it for previews).
 */
import { Buf } from './art.ts';

export type V3 = [number, number, number];
/** A face colour: one palette index, or one per world position on the face. */
export type Paint = number | ((x: number, y: number, z: number) => number | 0);

export interface BoxPaint {
  top: Paint;
  left: Paint;
  right: Paint;
}

export class Iso {
  b: Buf;
  /** Screen position of the world origin (the prop's ground anchor). */
  ox: number;
  oy: number;

  constructor(b: Buf, ox: number, oy: number) {
    this.b = b;
    this.ox = ox;
    this.oy = oy;
    b.ax = ox;
    b.ay = oy;
  }

  /** World → screen (continuous). */
  at(x: number, y: number, z: number): [number, number] {
    return [this.ox + x - y, this.oy + (x + y) / 2 - z];
  }

  /**
   * Screen → world on the plane through three points: solves
   * x - y = sx - ox, (x + y) / 2 - z = sy - oy and n · p = k for p.
   */
  planeOf(a: V3, b: V3, c: V3): (sx: number, sy: number) => V3 {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const k = n[0] * a[0] + n[1] * a[1] + n[2] * a[2];
    return (sx, sy) => {
      // y = x - d; z = x - d/2 - e  →  substitute into n · p = k
      const d = sx - this.ox;
      const e = sy - this.oy;
      const den = n[0] + n[1] + n[2];
      const x = Math.abs(den) < 1e-9 ? 0 : (k + n[1] * d + n[2] * (d / 2 + e)) / den;
      return [x, x - d, x - d / 2 - e];
    };
  }

  /**
   * Fill a planar polygon. A pixel is in when its centre is (even-odd rule);
   * paint callbacks get that centre back in world space, on the polygon's plane.
   */
  poly(pts: V3[], paint: Paint, solve: (sx: number, sy: number) => V3 = this.planeOf(pts[0], pts[1], pts[2])) {
    const s = pts.map(p => this.at(...p));
    const x0 = Math.floor(Math.min(...s.map(p => p[0])));
    const x1 = Math.ceil(Math.max(...s.map(p => p[0])));
    const y0 = Math.floor(Math.min(...s.map(p => p[1])));
    const y1 = Math.ceil(Math.max(...s.map(p => p[1])));
    for (let py = y0; py <= y1; py++)
      for (let px = x0; px <= x1; px++) {
        const cx = px + 0.5;
        const cy = py + 0.5;
        let inside = false;
        for (let i = 0, j = s.length - 1; i < s.length; j = i++) {
          const [xi, yi] = s[i];
          const [xj, yj] = s[j];
          if (yi > cy !== yj > cy && cx < ((xj - xi) * (cy - yi)) / (yj - yi) + xi) inside = !inside;
        }
        if (!inside) continue;
        let c: number;
        if (typeof paint === 'number') c = paint;
        else {
          const w = solve(cx, cy);
          c = paint(w[0], w[1], w[2]);
        }
        if (c) this.b.set(px, py, c);
      }
  }

  // Inverse projections onto axis-aligned planes, for paint callbacks.
  private onX = (X: number) => (sx: number, sy: number): V3 => {
    const y = X - (sx - this.ox);
    return [X, y, this.oy + (X + y) / 2 - sy];
  };
  private onY = (Y: number) => (sx: number, sy: number): V3 => {
    const x = sx - this.ox + Y;
    return [x, Y, this.oy + (x + Y) / 2 - sy];
  };
  private onZ = (Z: number) => (sx: number, sy: number): V3 => {
    const d = sx - this.ox; // x - y
    const s = 2 * (sy - this.oy + Z); // x + y
    return [(s + d) / 2, (s - d) / 2, Z];
  };

  /** Face of the plane X = x (seen from +X: a "right" face). */
  faceX(x: number, y0: number, y1: number, z0: number, z1: number, paint: Paint) {
    this.poly([[x, y0, z0], [x, y1, z0], [x, y1, z1], [x, y0, z1]], paint, this.onX(x));
  }
  /** Face of the plane Y = y (seen from +Y: a "left" face). */
  faceY(y: number, x0: number, x1: number, z0: number, z1: number, paint: Paint) {
    this.poly([[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]], paint, this.onY(y));
  }
  /** Face of the plane Z = z (a top). */
  faceZ(z: number, x0: number, x1: number, y0: number, y1: number, paint: Paint) {
    this.poly([[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], paint, this.onZ(z));
  }

  /** A solid box from (x0, y0, z0) to (x1, y1, z1): its three visible faces. */
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, p: BoxPaint) {
    this.faceX(x1, y0, y1, z0, z1, p.right);
    this.faceY(y1, x0, x1, z0, z1, p.left);
    this.faceZ(z1, x0, x1, y0, y1, p.top);
  }

  /** A 1px line between two world points. */
  line(a: V3, b: V3, c: number) {
    const [x0, y0] = this.at(...a);
    const [x1, y1] = this.at(...b);
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= n; i++) this.b.set(Math.floor(x0 + ((x1 - x0) * i) / n), Math.floor(y0 + ((y1 - y0) * i) / n), c);
  }

  /** One pixel at a world point. */
  dot(x: number, y: number, z: number, c: number) {
    const [sx, sy] = this.at(x, y, z);
    this.b.set(Math.floor(sx), Math.floor(sy), c);
  }
}

/** Stone, plaster, paper: top > lit left > shaded right. */
export const PAPER_BOX = (top: number, left: number, right: number): BoxPaint => ({ top, left, right });
