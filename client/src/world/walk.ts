/**
 * How Mio gets around the island. A nav map is built from what is really there
 * (coast, water, the cabin, fences, trunks, rocks), then A* finds a way round
 * it. She likes stone paths, steps around flowers, walks through the gate's
 * opening, and only sets out for places she can reach.
 *
 * Everything is in ground units: 16 per tile along each axis, the same space
 * the landmarks are modelled in (screen x = u − v, y = (u + v) / 2).
 *
 * Pure TypeScript with erasable syntax only (Node imports it for tests).
 */
import type { Plot, Prop, World } from './world.ts';

export interface Pt { x: number; y: number }
type UV = [number, number];

const TILE = 16;
/** Nav cells are 4 units wide: four to a tile side. */
const CELL = 4;
/** Half the width of her stance: how far she keeps from things. */
const FEET = 2.5;

const toUV = (p: Pt): UV => [p.y + p.x / 2, p.y - p.x / 2];
const toXY = ([u, v]: UV): Pt => ({ x: u - v, y: (u + v) / 2 });

/** A footprint on the ground, as a rectangle in units. */
interface Rect { u0: number; v0: number; u1: number; v1: number }

const box = (u: number, v: number, hu: number, hv = hu): Rect => ({ u0: u - hu, v0: v - hv, u1: u + hu, v1: v + hv });

/** What a prop blocks; sizes match the models in landmarks.ts and art.ts. */
function footprint(p: Prop): Rect[] {
  const u = p.i * TILE + 8 + p.dy + p.dx / 2;
  const v = p.j * TILE + 8 + p.dy - p.dx / 2;
  switch (p.kind) {
    case 'cabin': return [{ u0: u - 10.5, v0: v - 7.5, u1: u + 10.5, v1: v + 9.5 }];
    case 'gate': return [box(u - 8.5, v, 2.5), box(u + 8.5, v, 2.5)]; // two pillars: walk between them
    case 'well': return [box(u, v, 5.5)];
    case 'lantern': return [box(u, v, 4.5)];
    case 'bench': return [box(u, v, 7.5, 2.6)];
    case 'sign': return [box(u, v, 2.5)];
    case 'fence': return [p.seed ? box(u, v, 1, 8) : box(u, v, 8, 1)];
    case 'bush': return [box(u, v, 4.5)];
    case 'rock': return [box(u, v, 3.5)];
    case 'mushroom': return [box(u, v, 1.5)];
    default: return []; // grass tufts and flowers are soft ground
  }
}

const plotXY = (p: Plot): Pt => ({ x: (p.i - p.j) * 16 + p.dx, y: (p.i + p.j) * 8 + 9 + p.dy });

export interface Trip {
  path: Pt[];
  /** Set when the trip ends at a tree to water: its base, and which way to face. */
  water?: { aim: Pt; facing: 1 | -1 };
}

export class Walk {
  private world: World;
  /** Blocked rectangles by tile, already grown by her stance. */
  private solid = new Map<string, Rect[]>();
  private flowers = new Map<string, UV[]>();
  /** Connected area of each cell; -1 where she can't stand. */
  private area: Int32Array;
  /** What each free cell costs to cross. */
  private price: Float32Array;
  private c0: number;
  private cols: number;

  constructor(world: World) {
    this.world = world;
    for (const p of world.props) {
      for (const r of footprint(p)) this.block(r);
      if (p.kind === 'flowers') {
        const at = toUV({ x: (p.i - p.j) * 16 + p.dx, y: (p.i + p.j) * 8 + 8 + p.dy });
        const k = `${Math.floor(at[0] / TILE)},${Math.floor(at[1] / TILE)}`;
        this.flowers.set(k, [...(this.flowers.get(k) ?? []), at]);
      }
    }
    for (const p of world.plots) this.block(box(...toUV(plotXY(p)), p.stage < 1 ? 1.5 : 2.2));

    let lo = Infinity;
    let hi = -Infinity;
    for (const k of world.tiles.keys()) for (const n of k.split(',').map(Number)) {
      lo = Math.min(lo, n);
      hi = Math.max(hi, n);
    }
    this.c0 = (lo * TILE) / CELL;
    this.cols = ((hi - lo + 1) * TILE) / CELL;
    this.area = new Int32Array(this.cols * this.cols).fill(-1);
    this.price = new Float32Array(this.cols * this.cols);
    this.label();
  }

  private block(r: Rect) {
    const g = { u0: r.u0 - FEET, v0: r.v0 - FEET, u1: r.u1 + FEET, v1: r.v1 + FEET };
    for (let i = Math.floor(g.u0 / TILE); i <= Math.floor(g.u1 / TILE); i++)
      for (let j = Math.floor(g.v0 / TILE); j <= Math.floor(g.v1 / TILE); j++) {
        const k = `${i},${j}`;
        const list = this.solid.get(k);
        if (list) list.push(g);
        else this.solid.set(k, [g]);
      }
  }

  private land(u: number, v: number) {
    const t = this.world.tiles.get(`${Math.floor(u / TILE)},${Math.floor(v / TILE)}`);
    return t && t !== 'water' ? t : null;
  }

  /** Cost of standing here per unit walked; Infinity where she can't. */
  private cost([u, v]: UV): number {
    const t = this.land(u, v);
    if (!t) return Infinity;
    // her whole stance stays on dry land
    for (const [a, b] of [[FEET, 0], [-FEET, 0], [0, FEET], [0, -FEET]]) if (!this.land(u + a, v + b)) return Infinity;
    const k = `${Math.floor(u / TILE)},${Math.floor(v / TILE)}`;
    for (const r of this.solid.get(k) ?? []) if (u > r.u0 && u < r.u1 && v > r.v0 && v < r.v1) return Infinity;
    for (const f of this.flowers.get(k) ?? []) if (Math.hypot(u - f[0], v - f[1]) < 6) return 4;
    return t === 'path' ? 0.5 : 1;
  }

  // cells ─────────────────────────────────────────────────────────────────────
  private cellOf([u, v]: UV) {
    const a = Math.floor(u / CELL) - this.c0;
    const b = Math.floor(v / CELL) - this.c0;
    return a < 0 || b < 0 || a >= this.cols || b >= this.cols ? -1 : a * this.cols + b;
  }
  private mid(c: number): UV {
    return [(Math.floor(c / this.cols) + this.c0 + 0.5) * CELL, ((c % this.cols) + this.c0 + 0.5) * CELL];
  }
  private open(a: number, b: number) {
    return a >= 0 && b >= 0 && a < this.cols && b < this.cols && this.price[a * this.cols + b] > 0;
  }
  /** Visit free neighbours; diagonals only where both sides are open, so she never cuts a corner. */
  private around(c: number, visit: (cell: number, step: number) => void) {
    const a = Math.floor(c / this.cols);
    const b = c % this.cols;
    for (let x = -1; x <= 1; x++)
      for (let y = -1; y <= 1; y++) {
        if ((!x && !y) || !this.open(a + x, b + y)) continue;
        if (x && y && !(this.open(a + x, b) && this.open(a, b + y))) continue;
        visit((a + x) * this.cols + b + y, x && y ? Math.SQRT2 : 1);
      }
  }

  private label() {
    const free: number[] = [];
    for (const k of this.world.tiles.keys()) {
      const [i, j] = k.split(',').map(Number);
      for (let a = 0; a < TILE; a += CELL)
        for (let b = 0; b < TILE; b += CELL) {
          const at: UV = [i * TILE + a + CELL / 2, j * TILE + b + CELL / 2];
          const price = this.cost(at);
          if (price === Infinity) continue;
          const c = this.cellOf(at);
          this.price[c] = price;
          free.push(c);
        }
    }
    let n = 0;
    for (const start of free) {
      if (this.area[start] >= 0) continue;
      const stack = [start];
      this.area[start] = n;
      while (stack.length)
        this.around(stack.pop()!, c => {
          if (this.area[c] >= 0) return;
          this.area[c] = n;
          stack.push(c);
        });
      n++;
    }
  }

  // queries ───────────────────────────────────────────────────────────────────
  canStand(p: Pt) {
    return this.cost(toUV(p)) < Infinity;
  }

  /** Cost of a straight walk, or Infinity if anything is in the way. */
  private straight(a: UV, b: UV): number {
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const n = Math.max(1, Math.ceil(d));
    let sum = 0;
    for (let k = 0; k <= n; k++) sum += this.cost([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
    return (sum / (n + 1)) * d;
  }

  isClear(a: Pt, b: Pt) {
    return this.straight(toUV(a), toUV(b)) < Infinity;
  }

  /** The closest cell she can stand on, or -1 on an island with none. */
  private nearest(p: UV): number {
    let best = -1;
    let bd = Infinity;
    for (let c = 0; c < this.area.length; c++) {
      if (this.area[c] < 0) continue;
      const m = this.mid(c);
      const d = Math.hypot(m[0] - p[0], m[1] - p[1]);
      if (d < bd) {
        bd = d;
        best = c;
      }
    }
    return best;
  }

  /** The nearest place she can stand (the point itself if it is fine). */
  nearestFree(p: Pt): Pt {
    if (this.canStand(p)) return p;
    const c = this.nearest(toUV(p));
    return c < 0 ? p : toXY(this.mid(c));
  }

  /** Waypoints from `from` to `to`, or null if there is no way there. */
  route(from: Pt, to: Pt): Pt[] | null {
    const a = toUV(from);
    const b = toUV(to);
    if (this.cost(b) === Infinity) return null;
    // snap both ends to cells that are joined to them by open ground
    const s = this.enter(a);
    const g = this.enter(b);
    if (s < 0 || g < 0 || this.area[s] !== this.area[g]) return null;
    const cells = this.search(s, g);
    if (!cells) return null;

    // pull the string tight wherever a straight line is no worse
    const pts: UV[] = [a, ...cells.map(c => this.mid(c)), b];
    const out: UV[] = [];
    let i = 0;
    while (i < pts.length - 1) {
      let j = i + 1;
      let sum = this.straight(pts[i], pts[j]);
      for (let k = i + 2; k < pts.length; k++) {
        sum += this.straight(pts[k - 1], pts[k]);
        if (this.straight(pts[i], pts[k]) <= sum * 1.02) j = k;
        else if (k - j > 12) break;
      }
      out.push(pts[j]);
      i = j;
    }
    return out.map(toXY);
  }

  private enter(p: UV): number {
    const c = this.cellOf(p);
    if (c >= 0 && this.area[c] >= 0 && this.straight(p, this.mid(c)) < Infinity) return c;
    let best = -1;
    let bd = Infinity;
    for (let x = -2; x <= 2; x++)
      for (let y = -2; y <= 2; y++) {
        const q = this.cellOf([p[0] + x * CELL, p[1] + y * CELL]);
        if (q < 0 || this.area[q] < 0) continue;
        const d = this.straight(p, this.mid(q));
        if (d < bd) {
          bd = d;
          best = q;
        }
      }
    return best;
  }

  /** A* over the cells (a binary heap keyed by f). */
  private search(s: number, g: number): number[] | null {
    const [gu, gv] = this.mid(g);
    const h = (c: number) => {
      const [u, v] = this.mid(c);
      return (Math.hypot(u - gu, v - gv) / CELL) * 0.5; // a path tile is the cheapest ground
    };
    const cost = new Float32Array(this.area.length).fill(Infinity);
    const prev = new Int32Array(this.area.length).fill(-1);
    const done = new Uint8Array(this.area.length);
    cost[s] = 0;
    const heap: [number, number][] = [[h(s), s]];
    const push = (e: [number, number]) => {
      let k = heap.push(e) - 1;
      while (k > 0) {
        const up = (k - 1) >> 1;
        if (heap[up][0] <= heap[k][0]) break;
        [heap[up], heap[k]] = [heap[k], heap[up]];
        k = up;
      }
    };
    const pop = () => {
      const top = heap[0];
      const last = heap.pop()!;
      if (heap.length) {
        heap[0] = last;
        for (let k = 0; ; ) {
          let m = k;
          for (const c of [2 * k + 1, 2 * k + 2]) if (c < heap.length && heap[c][0] < heap[m][0]) m = c;
          if (m === k) break;
          [heap[m], heap[k]] = [heap[k], heap[m]];
          k = m;
        }
      }
      return top[1];
    };
    while (heap.length) {
      const c = pop();
      if (c === g) {
        const out = [c];
        for (let q = prev[c]; q >= 0; q = prev[q]) out.push(q);
        return out.reverse();
      }
      if (done[c]) continue;
      done[c] = 1;
      this.around(c, (q, step) => {
        const next = cost[c] + step * this.price[q];
        if (done[q] || next >= cost[q]) return;
        cost[q] = next;
        prev[q] = c;
        push([next + h(q), q]);
      });
    }
    return null;
  }

  /** Would a tree or the cabin hide her here? */
  private hidden(p: Pt) {
    if (p.y < 8 && p.y > -22 && Math.abs(p.x) < 18) return true;
    return this.world.plots.some(q => {
      if (q.stage < 2) return false;
      const t = plotXY(q);
      return t.y > p.y && t.y - p.y < 34 && Math.abs(t.x - p.x) < 12;
    });
  }

  /**
   * Somewhere worth going: often a tree to water (today's first of all), else a
   * stroll to open ground nearby where you can see her.
   */
  trip(from: Pt, rnd: () => number = Math.random): Trip | null {
    if (rnd() < 0.5) {
      const alive = this.world.plots.filter(p => !p.withered && !p.fallow);
      const today = alive.find(p => p.today);
      const near = alive.filter(p => p.stage >= 1 && Math.hypot(p.i, p.j) < 7);
      for (let k = 0; k < 6; k++) {
        const p = today && k === 0 && rnd() < 0.4 ? today : near[Math.floor(rnd() * near.length)];
        if (!p) break;
        const t = plotXY(p);
        // stand beside the trunk, on whichever side is nearer and free
        const sides = ([1, -1] as const)
          .map(facing => ({ facing, at: { x: t.x - 13 * facing, y: t.y + 3 } }))
          .filter(s => this.canStand(s.at) && !this.hidden(s.at))
          .sort((a, b) => Math.abs(a.at.x - from.x) - Math.abs(b.at.x - from.x));
        for (const s of sides) {
          const path = this.route(from, s.at);
          if (path) return { path, water: { aim: { x: t.x, y: t.y - 1 }, facing: s.facing } };
        }
      }
    }
    for (let k = 0; k < 40; k++) {
      // a spot 2 to 10 steps off, in any direction, but never too far from home
      const turn = rnd() * 2 * Math.PI;
      const d = 30 + rnd() * 130;
      const at = { x: from.x + Math.cos(turn) * d, y: from.y + (Math.sin(turn) * d) / 2 };
      if (!this.canStand(at) || Math.hypot(at.x, at.y * 2) > Math.max(230, Math.hypot(from.x, from.y * 2))) continue;
      if (k < 30 && this.hidden(at)) continue;
      const path = this.route(from, at);
      if (path) return { path };
    }
    return null;
  }
}
