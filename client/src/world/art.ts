/**
 * FocusForest pixel art — every sprite in the app is drawn here, by code.
 *
 * Sprites are palette-indexed buffers (one byte per pixel, 0 = transparent),
 * so the whole world stays inside one tiny palette — paper, ink, cobalt and
 * lime, like a risograph poster — and can be re-coloured at once (day / night)
 * by swapping the palette, never the art.
 *
 * Pure TypeScript with no DOM: the browser renders it to canvases, and
 * tools/pixel/generate.mjs imports the same file in Node for icons and
 * previews. Keep it to erasable syntax (no enums, no parameter properties).
 *
 * Techniques, applied by rule:
 *  - one light source (top-left) for canopies, trunks, props and island faces
 *  - foliage as Poisson-spaced leaf clumps, each lit as its own sphere inside
 *    the crown's sphere, with cast shadows between clumps
 *  - hue-shifted ramps: greens fall toward teal and cobalt in shadow
 *  - coloured sel-out inside the silhouette, a 1px ink outline outside it
 *  - lone pixels cleaned up so shading reads in clusters
 */

// ── Palette ──────────────────────────────────────────────────────────────────
export const C = {
  T: 0,
  INK: 1,
  PAPER: 2,
  PAPER2: 3,
  PAPER3: 4,
  COB: 5,
  COBD: 6,
  COBDD: 7,
  COBL: 8,
  LIME: 9,
  LIMED: 10,
  LIMEL: 11,
  TEAL: 12,
  WHITE: 13,
  PINE: 14,
  SKY: 15, // background cobalt (separate slot so night can darken it alone)
  GRID: 16, // background grid lines
} as const;

/** Day palette — index → hex. Index 0 is transparent. */
export const PAL_DAY: readonly string[] = [
  '#00000000',
  '#0D0D14', // INK
  '#EEEDE3', // PAPER
  '#CFCEC1', // PAPER2
  '#9F9E90', // PAPER3
  '#2244F2', // COB
  '#1529B0', // COBD
  '#0B1666', // COBDD
  '#8096FF', // COBL
  '#84EE3E', // LIME
  '#36B537', // LIMED
  '#D7FBA3', // LIMEL
  '#11795C', // TEAL
  '#FFFFFF', // WHITE
  '#0C4A44', // PINE
  '#2244F2', // SKY
  '#7FEA45', // GRID
];

/** Night palette — same art, moonlit. */
export const PAL_NIGHT: readonly string[] = [
  '#00000000',
  '#06060C',
  '#B9BEDD',
  '#8F95BD',
  '#63698F',
  '#1A2FB8',
  '#101F80',
  '#070E45',
  '#6276E0',
  '#4FBF4E',
  '#237F3A',
  '#9FE07F',
  '#0B5048',
  '#FFFFFF',
  '#06302E',
  '#0E1B78',
  '#2E46C9',
];

// ── Buffer ───────────────────────────────────────────────────────────────────
export class Buf {
  w: number;
  h: number;
  px: Uint8Array;
  /** Anchor: the pixel that sits on the ground point (for trees and props). */
  ax = 0;
  ay = 0;
  constructor(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.px = new Uint8Array(w * h);
  }
  in(x: number, y: number) {
    return x >= 0 && y >= 0 && x < this.w && y < this.h;
  }
  get(x: number, y: number) {
    return this.in(x, y) ? this.px[y * this.w + x] : 0;
  }
  set(x: number, y: number, c: number) {
    x = Math.round(x);
    y = Math.round(y);
    if (this.in(x, y)) this.px[y * this.w + x] = c;
  }
  /** Set only where empty. */
  under(x: number, y: number, c: number) {
    if (!this.get(Math.round(x), Math.round(y))) this.set(x, y, c);
  }
  rect(x: number, y: number, w: number, h: number, c: number) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c);
  }
  clone() {
    const b = new Buf(this.w, this.h);
    b.px.set(this.px);
    b.ax = this.ax;
    b.ay = this.ay;
    return b;
  }
  /** Copy `src` onto this buffer with its top-left at (ox, oy). */
  blit(src: Buf, ox: number, oy: number) {
    for (let y = 0; y < src.h; y++)
      for (let x = 0; x < src.w; x++) {
        const c = src.px[y * src.w + x];
        if (c) this.set(ox + x, oy + y, c);
      }
  }
  /** Draw a text-art pattern: each char maps to a palette index via `key`. */
  pattern(rows: string[], ox: number, oy: number, key: Record<string, number>) {
    rows.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        const c = key[row[x]];
        if (c) this.set(ox + x, oy + y, c);
      }
    });
  }
}

// ── Randomness ───────────────────────────────────────────────────────────────
export function mulberry32(seed: number) {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Stable 32-bit hash of a string (FNV-1a). */
export function hashStr(s: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function fmix(h: number) {
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

/** Hash of integer coordinates → [0, 1). Fully mixed, so no diagonal banding. */
export function hash2(x: number, y: number, seed = 0) {
  return fmix((x | 0) + fmix((y | 0) + fmix((seed | 0) + 0x9e3779b9))) / 4294967296;
}

// ── Shading helpers ──────────────────────────────────────────────────────────
const BAYER4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];
export function bayer(x: number, y: number) {
  return (BAYER4[y & 3][x & 3] + 0.5) / 16;
}

/** Pick from a dark→light ramp for v∈[0,1], dithering in a thin band at each step. */
export function ramp(colors: readonly number[], v: number, x: number, y: number, band = 0.08) {
  const n = colors.length;
  const f = Math.max(0, Math.min(0.9999, v)) * n;
  let i = Math.floor(f);
  const frac = f - i;
  if (band > 0 && i < n - 1 && frac > 1 - band && (frac - (1 - band)) / band > bayer(x, y)) i += 1;
  return colors[Math.min(n - 1, i)];
}

const LIGHT = (() => {
  const v = [-0.6, -0.72, 0.55];
  const l = Math.hypot(v[0], v[1], v[2]);
  return v.map(a => a / l);
})();

function sphereLight(nx: number, ny: number) {
  const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
  return Math.max(0, nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]);
}

/** Shade map: what each colour becomes in shadow. */
export const SHADE: Record<number, number> = {
  [C.LIMEL]: C.LIME,
  [C.LIME]: C.LIMED,
  [C.LIMED]: C.TEAL,
  [C.TEAL]: C.PINE,
  [C.PAPER]: C.PAPER2,
  [C.PAPER2]: C.PAPER3,
  [C.PAPER3]: C.COBD,
  [C.WHITE]: C.PAPER,
  [C.COBL]: C.COB,
  [C.COB]: C.COBD,
  [C.COBD]: C.COBDD,
};

/** 1px outline around everything opaque (4-neighbourhood keeps corners clean). */
export function outline(b: Buf, color: number = C.INK) {
  const add: number[] = [];
  for (let y = 0; y < b.h; y++)
    for (let x = 0; x < b.w; x++) {
      if (b.get(x, y)) continue;
      if (b.get(x - 1, y) || b.get(x + 1, y) || b.get(x, y - 1) || b.get(x, y + 1)) add.push(y * b.w + x);
    }
  for (const i of add) b.px[i] = color;
}

/** Replace isolated single pixels with their most common neighbour. */
export function cleanOrphans(b: Buf, protect: number[] = []) {
  const out = b.px.slice();
  for (let y = 0; y < b.h; y++)
    for (let x = 0; x < b.w; x++) {
      const c = b.get(x, y);
      if (!c || protect.includes(c)) continue;
      const ns = [b.get(x - 1, y), b.get(x + 1, y), b.get(x, y - 1), b.get(x, y + 1)];
      if (ns.includes(c) || ns.includes(0)) continue;
      const count = new Map<number, number>();
      for (const n of ns) count.set(n, (count.get(n) ?? 0) + 1);
      out[y * b.w + x] = [...count.entries()].sort((a, z) => z[1] - a[1])[0][0];
    }
  b.px = out;
}

// ── Trees ────────────────────────────────────────────────────────────────────
export type Species = 'oak' | 'pine' | 'birch' | 'palm' | 'maple';
export const SPECIES: Species[] = ['oak', 'pine', 'birch', 'palm', 'maple'];
export const SPECIES_NAMES: Record<Species, string> = {
  oak: 'Oak',
  pine: 'Pine',
  birch: 'Birch',
  palm: 'Palm',
  maple: 'Round maple',
};

export interface TreeOpts {
  species: Species;
  stage: number; // 0–4
  /** 0–4: 3 = blossoms, 4 = full spirit bloom. */
  glow?: number;
  withered?: boolean;
  seed?: number;
}

// Sprite frame shared by every tree, so they line up on tiles.
export const TREE_W = 48;
export const TREE_H = 60;
const AX = 24;
const AY = 55;

const LEAF = [C.PINE, C.TEAL, C.LIMED, C.LIME, C.LIMEL];
const LEAF_PINE = [C.PINE, C.PINE, C.TEAL, C.LIMED, C.LIME];
const BLOOM = [C.COBD, C.COBL, C.PAPER2, C.PAPER, C.WHITE];
const BARK = [C.INK, C.COBDD, C.COBD, C.COB]; // dark → light
const BIRCH = [C.PAPER3, C.PAPER2, C.PAPER, C.WHITE];
const DEAD = [C.INK, C.COBDD, C.PAPER3, C.PAPER2];

interface Clump {
  x: number;
  y: number;
  r: number;
}

/** Leaf-clump canopy inside an ellipse. Returns which pixels are leaves. */
function canopy(
  b: Buf,
  o: { cx: number; cy: number; rx: number; ry: number; clumpR: number; count: number; colors: readonly number[]; rand: () => number; flatBottom?: number }
) {
  const { cx, cy, rx, ry, clumpR, count, colors, rand } = o;
  const flat = o.flatBottom ?? 0.5;
  const clumps: Clump[] = [];
  let guard = 0;
  while (clumps.length < count && guard++ < 8000) {
    const a = rand() * Math.PI * 2;
    const rr = Math.sqrt(rand());
    const x = cx + Math.cos(a) * rx * rr;
    const y = cy + Math.sin(a) * ry * rr;
    if (y > cy + ry * flat) continue;
    if (clumps.some(c => Math.hypot(c.x - x, c.y - y) < clumpR * 0.95)) continue;
    clumps.push({ x, y, r: clumpR * (0.85 + rand() * 0.3) });
  }
  clumps.push({ x: cx, y: cy + ry * 0.1, r: clumpR * 1.35 });
  clumps.sort((a, z) => a.y + a.x * 0.15 - (z.y + z.x * 0.15));

  const owner = new Map<number, number>();
  const pad = Math.ceil(clumpR * 1.6);
  for (let y = Math.floor(cy - ry) - pad; y <= Math.ceil(cy + ry) + pad; y++)
    for (let x = Math.floor(cx - rx) - pad; x <= Math.ceil(cx + rx) + pad; x++) {
      if (!b.in(x, y)) continue;
      for (let i = clumps.length - 1; i >= 0; i--) {
        const c = clumps[i];
        const dx = x + 0.5 - c.x;
        const dy = y + 0.5 - c.y;
        if (dx * dx + dy * dy <= c.r * c.r) {
          owner.set(y * b.w + x, i);
          break;
        }
      }
    }
  const own = (x: number, y: number) => owner.get(y * b.w + x);
  const isLeaf = (x: number, y: number) => b.in(x, y) && owner.has(y * b.w + x);

  for (const [key, i] of owner) {
    const x = key % b.w;
    const y = Math.floor(key / b.w);
    const c = clumps[i];
    const local = sphereLight((x + 0.5 - c.x) / c.r, (y + 0.5 - c.y) / c.r);
    const global = sphereLight(
      Math.max(-1, Math.min(1, (x + 0.5 - cx) / (rx + clumpR))),
      Math.max(-1, Math.min(1, (y + 0.5 - cy) / (ry + clumpR)))
    );
    let v = 0.42 * local + 0.72 * global - 0.12;
    for (const [dx, dy] of [
      [0, 1],
      [0, 2],
      [1, 1],
    ]) {
      const ow = own(x + dx, y + dy);
      if (ow !== undefined && ow > i) {
        v -= dy === 1 && dx === 0 ? 0.3 : 0.15;
        break;
      }
    }
    b.set(x, y, ramp(colors, v, x, y, 0));
  }
  // Sel-out: lower and right silhouette in the ramp's darkest colour.
  for (const key of owner.keys()) {
    const x = key % b.w;
    const y = Math.floor(key / b.w);
    if (!isLeaf(x, y + 1) || (!isLeaf(x + 1, y) && y > cy - ry * 0.3)) b.set(x, y, colors[0]);
  }
  // Highlight arcs on lit clumps.
  const top = colors[colors.length - 1];
  clumps.forEach((c, idx) => {
    if (c.x - cx > rx * 0.35 || c.y - cy > -ry * 0.2) return;
    const r = c.r * 0.5;
    for (let a = Math.PI * 1.12; a <= Math.PI * 1.42; a += 0.12) {
      const gx = Math.round(c.x + Math.cos(a) * r);
      const gy = Math.round(c.y + Math.sin(a) * r);
      if (own(gx, gy) === idx) b.set(gx, gy, top);
    }
  });
  return { isLeaf, clumps };
}

function trunk(b: Buf, o: { x: number; base: number; top: number; w0: number; w1: number; colors: readonly number[]; lean?: number; birch?: boolean }) {
  const h = o.base - o.top;
  for (let i = 0; i <= h; i++) {
    const t = i / Math.max(1, h);
    let w = Math.max(1, Math.round(o.w0 + (o.w1 - o.w0) * t));
    if (i === 0 && o.w0 >= 3) w += 2; // root flare
    const cx = o.x + (o.lean ?? 0) * t * t;
    const left = Math.round(cx - w / 2);
    for (let k = 0; k < w; k++) {
      const u = w === 1 ? 0.4 : k / (w - 1);
      let c = u < 0.3 ? o.colors[3] : u < 0.65 ? o.colors[2] : o.colors[1];
      if (w >= 3 && k === w - 1) c = o.colors[0];
      if (o.birch && ((i * 7 + k * 3) % 11 === 0 || (i % 5 === 2 && k === Math.floor(w / 2)))) c = C.INK;
      b.set(left + k, o.base - i, c);
    }
  }
}

function line(b: Buf, x0: number, y0: number, x1: number, y1: number, c: number) {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
  for (let i = 0; i <= n; i++) b.set(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, c);
}

function sprout(b: Buf, glow: number) {
  const leaf = glow >= 3 ? BLOOM : LEAF;
  b.rect(AX, AY - 6, 1, 6, C.LIMED);
  b.set(AX, AY - 7, C.LIME);
  b.pattern(['..##', '.###', '####', '##..'], AX - 4, AY - 10, { '#': leaf[3] });
  b.pattern(['##..', '###.', '####', '..##'], AX + 1, AY - 9, { '#': leaf[2] });
  b.set(AX - 3, AY - 9, leaf[4]);
  b.set(AX - 2, AY - 10, leaf[4]);
}

function seed(b: Buf) {
  // soil mound with a seed peeking out
  b.pattern(['..aaaa..', '.abbbba.', 'abbbbbba'], AX - 4, AY - 2, { a: C.PAPER2, b: C.PAPER3 });
  b.set(AX - 1, AY - 3, C.LIMEL);
  b.set(AX, AY - 3, C.LIME);
  b.set(AX, AY - 4, C.LIME);
}

function dead(b: Buf, stage: number, rand: () => number) {
  const h = [6, 8, 12, 15, 18][stage];
  trunk(b, { x: AX, base: AY, top: AY - h, w0: Math.max(2, stage), w1: 1, colors: DEAD });
  // a few crooked bare branches
  const branch = (x: number, y: number, dx: number, len: number) => {
    let px = x;
    let py = y;
    for (let i = 0; i < len; i++) {
      px += dx;
      py -= rand() > 0.35 ? 1 : 0;
      b.set(px, py, i < 2 ? C.COBDD : C.PAPER3);
    }
  };
  if (stage >= 2) {
    branch(AX, AY - Math.round(h * 0.55), -1, 3 + stage);
    branch(AX + 1, AY - Math.round(h * 0.75), 1, 2 + stage);
    branch(AX, AY - h, rand() > 0.5 ? 1 : -1, 2 + Math.floor(stage / 2));
  }
  // fallen leaves
  for (let i = 0; i < 2 + stage; i++) b.set(AX - 6 + Math.floor(rand() * 13), AY - Math.floor(rand() * 2), rand() > 0.5 ? C.PAPER3 : C.PAPER2);
}

// Size table per stage for the leafy species.
const ROUND = [
  null,
  null,
  { trunk: 9, w0: 2, w1: 1, rx: 6.5, ry: 5.5, clumpR: 3.2, count: 5 },
  { trunk: 13, w0: 3, w1: 2, rx: 9.5, ry: 8, clumpR: 3.8, count: 9 },
  { trunk: 17, w0: 4, w1: 3, rx: 14, ry: 11.5, clumpR: 4.4, count: 16 },
];

function roundTree(b: Buf, stage: number, colors: readonly number[], rand: () => number, kind: 'oak' | 'maple' | 'birch') {
  const s = ROUND[stage]!;
  const rx = kind === 'birch' ? s.rx * 0.7 : kind === 'maple' ? s.rx * 0.92 : s.rx;
  const ry = kind === 'birch' ? s.ry * 1.25 : kind === 'maple' ? s.ry * 1.02 : s.ry;
  const cy = AY - s.trunk - ry * 0.55;
  const crownBottom = cy + ry * 0.5;
  trunk(b, {
    x: AX,
    base: AY,
    top: Math.round(cy),
    w0: kind === 'birch' ? Math.max(2, s.w0 - 1) : s.w0,
    w1: kind === 'birch' ? Math.max(1, s.w1 - 1) : s.w1,
    colors: kind === 'birch' ? BIRCH : BARK,
    birch: kind === 'birch',
  });
  if (stage >= 3 && kind !== 'birch') {
    const y = Math.round(crownBottom) + 1;
    line(b, AX - 1, y, AX - 4, y - 3, BARK[2]);
    line(b, AX + 1, y, AX + 4, y - 3, BARK[1]);
  }
  const { isLeaf } = canopy(b, {
    cx: AX + 0.5,
    cy,
    rx,
    ry,
    clumpR: kind === 'maple' ? s.clumpR * 1.25 : s.clumpR,
    count: kind === 'maple' ? Math.ceil(s.count * 0.7) : s.count,
    colors,
    rand,
    flatBottom: kind === 'maple' ? 0.6 : 0.45,
  });
  // The crown shades the top of the trunk.
  for (let x = AX - 4; x <= AX + 4; x++)
    for (let y = Math.round(crownBottom) - 2; y < AY - 1; y++) {
      if (isLeaf(x, y)) continue;
      if (isLeaf(x, y - 1) && b.get(x, y)) b.set(x, y, kind === 'birch' ? C.PAPER3 : C.INK);
    }
  return { isLeaf, cy, rx, ry };
}

function pineTree(b: Buf, stage: number, colors: readonly number[]) {
  const tiers = [0, 0, 3, 4, 6][stage];
  const height = [0, 0, 16, 26, 40][stage];
  const width = [0, 0, 7, 10, 14][stage];
  trunk(b, { x: AX, base: AY, top: AY - 5, w0: Math.max(2, stage - 1), w1: Math.max(2, stage - 1), colors: BARK });
  const top = AY - 3 - height;
  for (let t = 0; t < tiers; t++) {
    const u = t / Math.max(1, tiers - 1); // 0 = top tier
    const tierTop = Math.round(top + (height - 6) * (t / tiers) * 0.95);
    const tierH = Math.round(6 + u * (height / tiers) * 0.9);
    const half = Math.round(2 + u * width);
    for (let y = 0; y <= tierH; y++) {
      const yy = tierTop + y;
      const hw = Math.round((half * (y + 1)) / (tierH + 1));
      for (let x = -hw; x <= hw; x++) {
        // droopy hem: edges sag one pixel
        const edge = Math.abs(x) >= hw - 1;
        const lx = (x + hw) / (2 * hw + 1); // 0 left → 1 right
        let v = 0.85 - lx * 0.55 - (y / tierH) * 0.35;
        if (y === tierH || (edge && y >= tierH - 1)) v -= 0.3;
        b.set(AX + x, yy + (edge && y === tierH ? 1 : 0), ramp(colors, v, AX + x, yy, 0.1));
      }
    }
    // highlight needles along the left slope
    for (let y = 1; y < tierH; y += 2) {
      const hw = Math.round((half * (y + 1)) / (tierH + 1));
      b.set(AX - hw + 1, tierTop + y, colors[4]);
    }
  }
  b.set(AX, top - 1, colors[3]);
}

function palmTree(b: Buf, stage: number, colors: readonly number[]) {
  const h = [0, 0, 12, 20, 29][stage];
  const lean = [0, 0, 2, 4, 6][stage];
  // segmented trunk: paper rings with grooves, leaning into the light
  for (let i = 0; i <= h; i++) {
    const t = i / h;
    const x = Math.round(AX + lean * t * t);
    const w = stage >= 4 ? 3 : 2;
    for (let k = 0; k < w; k++) b.set(x - 1 + k, AY - i, i % 3 === 0 ? C.PAPER3 : k === 0 ? C.PAPER : k === w - 1 ? C.PAPER3 : C.PAPER2);
  }
  const tx = Math.round(AX + lean);
  const ty = AY - h - 1;
  const len = [0, 0, 7, 11, 14][stage];
  // fronds: [angle°, length factor, lit]; back ones first so front ones overlap
  const fronds: [number, number, boolean][] = [
    [-150, 0.8, true], [-30, 0.8, false], [-110, 0.7, true], [-70, 0.7, false],
    [180, 1, true], [0, 1, false], [150, 0.95, true], [30, 0.95, false], [100, 0.6, true],
  ];
  for (const [deg, lf, lit] of fronds.slice(0, stage >= 4 ? 9 : stage >= 3 ? 7 : 5)) {
    const a = (deg * Math.PI) / 180;
    const L = len * lf;
    for (let s = 0; s <= L; s += 0.5) {
      const t = s / L;
      const x = tx + Math.cos(a) * s * 1.15;
      const y = ty + Math.sin(a) * s * 0.6 + t * t * L * 0.5; // droops toward the tip
      b.set(x, y, colors[lit ? 3 : 2]);
      // leaflets fan down from the spine, longest mid-frond
      const leaf = Math.round(Math.sin(Math.PI * Math.min(1, t * 1.1)) * 3);
      for (let k = 1; k <= leaf; k++) b.set(x + (Math.cos(a) > 0 ? 1 : -1) * (k > 2 ? 1 : 0), y + k, colors[k === leaf ? (lit ? 2 : 1) : lit ? 3 : 2]);
      if (t < 0.6 && lit) b.set(x, y - 1, colors[4]);
    }
  }
  if (stage >= 3) {
    b.pattern(['ab', 'bc'], tx - 2, ty + 1, { a: C.PAPER, b: C.PAPER2, c: C.PAPER3 });
    b.pattern(['ab', 'bc'], tx + 1, ty + 2, { a: C.PAPER, b: C.PAPER2, c: C.PAPER3 });
  }
}

/** Blossoms scattered over a leafy crown (glow 3). */
function blossoms(b: Buf, isLeaf: (x: number, y: number) => boolean, rand: () => number, n: number) {
  let placed = 0;
  let tries = 0;
  const pts: [number, number][] = [];
  while (placed < n && tries++ < 800) {
    const x = Math.floor(rand() * b.w);
    const y = Math.floor(rand() * b.h);
    if (!isLeaf(x, y) || !isLeaf(x + 1, y + 1) || !isLeaf(x - 1, y - 1)) continue;
    if (pts.some(([px, py]) => Math.abs(px - x) + Math.abs(py - y) < 5)) continue;
    pts.push([x, y]);
    b.set(x, y, C.WHITE);
    b.set(x + 1, y, C.PAPER);
    b.set(x, y + 1, C.PAPER2);
    b.set(x - 1, y, C.PAPER);
    b.set(x, y - 1, C.PAPER);
    placed++;
  }
}

/** Build one tree sprite. Anchor (ax, ay) is the ground point under the trunk. */
export function drawTree(o: TreeOpts): Buf {
  const b = new Buf(TREE_W, TREE_H);
  b.ax = AX;
  b.ay = AY;
  const stage = Math.max(0, Math.min(4, Math.floor(o.stage)));
  const glow = o.glow ?? 0;
  const rand = mulberry32((o.seed ?? 7) * 131 + stage * 17 + SPECIES.indexOf(o.species) * 7);

  if (o.withered) {
    dead(b, Math.max(1, stage), rand);
  } else if (stage === 0) {
    seed(b);
  } else if (stage === 1) {
    sprout(b, glow);
  } else {
    const spirit = glow >= 4 && stage >= 3; // full bloom: the crown turns to blossom
    if (o.species === 'pine') {
      pineTree(b, stage, spirit ? BLOOM : LEAF_PINE);
    } else if (o.species === 'palm') {
      palmTree(b, stage, spirit ? BLOOM : LEAF);
    } else {
      const { isLeaf } = roundTree(b, stage, spirit ? BLOOM : LEAF, rand, o.species);
      if (glow === 3 || (glow >= 3 && stage === 2)) blossoms(b, isLeaf, rand, stage * 2 + 1);
    }
  }
  cleanOrphans(b, [C.WHITE, C.PAPER, C.LIMEL, C.PAPER2, C.PAPER3, C.INK]);
  outline(b);
  return b;
}

/**
 * Two-frame sway: the crown shifts one pixel, the trunk stays put. Rows above
 * `pivot` move; the row at the pivot bends by half (every other column).
 */
export function swayFrame(src: Buf, dir: 1 | -1): Buf {
  const b = new Buf(src.w, src.h);
  b.ax = src.ax;
  b.ay = src.ay;
  // Pivot: halfway up the visible sprite.
  let topRow = src.h;
  for (let y = 0; y < src.h && topRow === src.h; y++) for (let x = 0; x < src.w; x++) if (src.get(x, y)) { topRow = y; break; }
  const pivot = Math.round(topRow + (src.ay - topRow) * 0.55);
  for (let y = 0; y < src.h; y++)
    for (let x = 0; x < src.w; x++) {
      const c = src.get(x, y);
      if (!c) continue;
      b.set(y < pivot ? x + dir : x, y, c);
    }
  // close any gap the shift opened between crown and trunk
  for (let x = 0; x < src.w; x++) if (!b.get(x, pivot - 1) && src.get(x, pivot - 1) && src.get(x - dir, pivot - 1)) b.set(x, pivot - 1, src.get(x - dir, pivot - 1));
  return b;
}

// ── Props ────────────────────────────────────────────────────────────────────
function finish(b: Buf, ax: number, ay: number, line = true) {
  b.ax = ax;
  b.ay = ay;
  if (line) outline(b);
  return b;
}

/** Home cabin — the island's anchor. Iso box with a gabled roof. */
export function drawCabin(): Buf {
  const b = new Buf(40, 44);
  const cx = 20;
  const base = 38; // front-bottom corner y
  // walls: left face lit (paper), right face shaded (paper2); 2:1 iso slopes
  const wallH = 11;
  for (let x = -12; x <= 12; x++) {
    const left = x < 0;
    const edgeY = base - Math.round(Math.abs(x) / 2); // bottom edge
    for (let y = 0; y < wallH; y++) {
      const yy = edgeY - y;
      let c: number = left ? C.PAPER : C.PAPER2;
      if (y === 0) c = left ? C.PAPER2 : C.PAPER3; // skirting
      if (x === 0) c = C.PAPER3; // corner
      b.set(cx + x, yy, c);
    }
  }
  // door on the right face, window on the left face
  for (let y = 0; y < 7; y++) for (let k = 0; k < 4; k++) b.set(cx + 4 + k, base - 3 - Math.floor((4 + k) / 2) - y + 1, y === 6 ? C.COBDD : C.INK);
  b.set(cx + 7, base - 7, C.LIMEL); // doorknob
  for (let y = 0; y < 5; y++)
    for (let k = 0; k < 5; k++) {
      const frame = y === 0 || y === 4 || k === 0 || k === 4 || y === 2 || k === 2;
      b.set(cx - 9 + k, base - 4 - Math.floor((9 - k) / 2) - y + 1, frame ? C.COBD : C.LIMEL);
    }
  // roof: two planes over the walls
  const roofBase = base - wallH; // eave line at the front corner
  for (let x = -15; x <= 15; x++) {
    const eave = roofBase - Math.round(Math.abs(x) / 2) + 1;
    const ridge = roofBase - 14 - Math.round(Math.abs(x) / 2) + 7;
    for (let y = ridge; y <= eave; y++) {
      const t = (y - ridge) / Math.max(1, eave - ridge);
      let c: number = x < 0 ? C.COB : C.COBD;
      if (y === eave) c = x < 0 ? C.COBD : C.COBDD;
      else if ((y - ridge) % 3 === 0 && t > 0.15 && (x & 1)) c = x < 0 ? C.COBD : C.COBDD; // shingle rows
      b.set(cx + x, y, c);
    }
  }
  // ridge highlight
  for (let x = -15; x <= 0; x++) b.set(cx + x, roofBase - 7 - Math.round(Math.abs(x) / 2), C.COBL);
  // chimney
  b.rect(cx + 6, roofBase - 14, 3, 6, C.PAPER2);
  b.rect(cx + 6, roofBase - 14, 1, 6, C.PAPER);
  b.rect(cx + 6, roofBase - 15, 3, 1, C.PAPER3);
  return finish(b, cx, base);
}

/** Stone lantern (tōrō) with a lit window. */
export function drawLantern(): Buf {
  const b = new Buf(12, 22);
  b.pattern(
    [
      '....aa....',
      '..abbbbc..',
      '.abbbbbbc.',
      'cccccccccc',
      '..bLLLLc..',
      '..bLWWLc..',
      '..bLLLLc..',
      '.abbbbbbc.',
      '...abbc...',
      '...abbc...',
      '...abbc...',
      '..abbbbc..',
      '.abbbbbbc.',
      '.cccccccc.',
    ],
    1,
    5,
    { a: C.PAPER, b: C.PAPER2, c: C.PAPER3, L: C.LIMEL, W: C.WHITE }
  );
  return finish(b, 6, 18);
}

/** Torii-style gate, in cobalt. */
export function drawGate(): Buf {
  const b = new Buf(34, 34);
  // pillars
  for (const px of [7, 25])
    for (let y = 9; y <= 30; y++) {
      b.rect(px, y, 3, 1, y > 27 ? C.INK : C.COB);
      b.set(px, y, y > 27 ? C.INK : C.COBL);
    }
  // top beam with upturned ends
  b.rect(2, 7, 30, 2, C.COB);
  b.rect(2, 7, 30, 1, C.COBL);
  b.set(1, 6, C.COB);
  b.set(32, 6, C.COB);
  b.rect(4, 9, 26, 1, C.COBDD);
  // tie beam
  b.rect(5, 13, 24, 2, C.COBD);
  b.rect(5, 13, 24, 1, C.COB);
  // plaque
  b.rect(15, 9, 4, 4, C.PAPER);
  b.set(16, 10, C.INK);
  b.set(17, 11, C.INK);
  return finish(b, 17, 30);
}

export function drawBench(): Buf {
  const b = new Buf(20, 14);
  b.pattern(
    ['....aaaaaaaaaaab', '..aaaaaaaaaaabb.', '.cccccccccccccb.', '.d...........d..', '.d...........d..'],
    1,
    4,
    { a: C.PAPER, b: C.PAPER2, c: C.PAPER3, d: C.INK }
  );
  return finish(b, 9, 9);
}

export function drawSign(): Buf {
  const b = new Buf(16, 20);
  b.pattern(
    ['aaaaaaaaaa', 'abbbbbbbbc', 'a.i.ii.i.c', 'abbbbbbbbc', 'cccccccccc', '....dd....', '....dd....', '....dd....', '....dd....', '....dd....'],
    3,
    4,
    { a: C.PAPER, b: C.PAPER2, c: C.PAPER3, d: C.COBD, i: C.COBD, '.': C.PAPER2 }
  );
  return finish(b, 8, 14);
}

export function drawRock(seedN: number): Buf {
  const rand = mulberry32(seedN * 31 + 5);
  const b = new Buf(14, 10);
  const rx = 3 + rand() * 2.5;
  const ry = 2 + rand() * 1.2;
  for (let y = 0; y < b.h; y++)
    for (let x = 0; x < b.w; x++) {
      const dx = (x + 0.5 - 7) / rx;
      const dy = (y + 0.5 - 6) / ry;
      if (dx * dx + dy * dy > 1 || y > 7) continue;
      const v = sphereLight(Math.max(-1, Math.min(1, dx)), Math.max(-1, Math.min(1, dy)));
      b.set(x, y, ramp([C.PAPER3, C.PAPER2, C.PAPER, C.WHITE], v, x, y, 0.12));
    }
  return finish(b, 7, 7);
}

export function drawFlowers(seedN: number): Buf {
  const rand = mulberry32(seedN * 17 + 3);
  const b = new Buf(12, 8);
  const n = 2 + Math.floor(rand() * 3);
  const petal = rand() > 0.5 ? C.PAPER : C.COBL;
  for (let i = 0; i < n; i++) {
    const x = 2 + Math.floor(rand() * 8);
    const y = 2 + Math.floor(rand() * 3);
    b.set(x, y + 1, C.LIMED);
    b.set(x, y + 2, C.LIMED);
    b.set(x - 1, y, petal);
    b.set(x + 1, y, petal);
    b.set(x, y - 1, petal);
    b.set(x, y, C.WHITE);
  }
  return finish(b, 6, 6, false);
}

export function drawTuft(seedN: number): Buf {
  const rand = mulberry32(seedN * 7 + 11);
  const b = new Buf(10, 6);
  const tall = rand() > 0.5;
  b.pattern(tall ? ['..a.....', '.ab..a..', '.bb.ab.a', 'bbbbbbbb'] : ['.a..a...', 'ab.ab.a.', 'bbbbbbb.'], 1, tall ? 1 : 2, { a: C.LIMEL, b: C.LIMED });
  return finish(b, 5, 5, false);
}

export function drawMushroom(): Buf {
  const b = new Buf(8, 8);
  b.pattern(['.aaab.', 'aWaaab', 'bbbbbc', '..dd..', '..dc..'], 1, 2, { a: C.PAPER, b: C.PAPER2, c: C.PAPER3, d: C.WHITE, W: C.COBL });
  return finish(b, 4, 6);
}

export function drawBush(seedN: number): Buf {
  const b = new Buf(16, 14);
  canopy(b, { cx: 8, cy: 8, rx: 4.5, ry: 3.2, clumpR: 2.6, count: 4, colors: LEAF, rand: mulberry32(seedN * 13 + 1), flatBottom: 0.8 });
  cleanOrphans(b, [C.LIMEL]);
  return finish(b, 8, 11);
}

// ── Sky & critters ───────────────────────────────────────────────────────────
/** Puffy poster cloud: paper top, cobalt-stippled underside, inked bottom edge. */
export function drawCloud(seedN: number, big = false): Buf {
  const rand = mulberry32(seedN * 101 + 9);
  const w = big ? 64 : 40;
  const h = big ? 24 : 16;
  const b = new Buf(w, h);
  const base = h - 4;
  const puffs: Clump[] = [];
  const n = big ? 6 : 4;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const r = (big ? 7 : 4.5) + rand() * (big ? 5 : 3) * (1 - Math.abs(t - 0.5));
    puffs.push({ x: 5 + t * (w - 10), y: base - r * 0.55, r });
  }
  for (let y = 0; y <= base; y++)
    for (let x = 0; x < w; x++) {
      if (!puffs.some(p => Math.hypot(x + 0.5 - p.x, y + 0.5 - p.y) <= p.r)) continue;
      const fromBottom = base - y;
      let c: number = C.PAPER;
      if (fromBottom <= 1) c = C.PAPER2;
      if (fromBottom === 0 && (x + y) % 2 === 0) c = C.COBL;
      b.set(x, y, c);
    }
  // ink only along the bottom edge, like the reference poster
  for (let x = 0; x < w; x++) {
    for (let y = h - 1; y >= 0; y--) {
      if (b.get(x, y)) {
        b.set(x, y + 1, C.INK);
        break;
      }
    }
  }
  b.ax = 0;
  b.ay = 0;
  return b;
}

export function drawBird(frame: 0 | 1): Buf {
  const b = new Buf(7, 4);
  b.pattern(frame === 0 ? ['a.....a', '.a...a.', '..aba..'] : ['.......', 'aaa.aaa', '...b...'], 0, 0, { a: C.INK, b: C.INK });
  return b;
}

export function drawButterfly(frame: 0 | 1): Buf {
  const b = new Buf(5, 4);
  b.pattern(frame === 0 ? ['aa.aa', 'abiba', '.a.a.'] : ['.....', '.aia.', '.a.a.'], 0, 0, { a: C.PAPER, b: C.WHITE, i: C.INK });
  return b;
}

export function drawSparkle(frame: number): Buf {
  const b = new Buf(7, 7);
  const f = frame % 3;
  if (f === 0) b.set(3, 3, C.WHITE);
  if (f === 1) b.pattern(['...a...', '...a...', '..aWa..', '...a...', '...a...'], 0, 1, { a: C.LIMEL, W: C.WHITE });
  if (f === 2) b.pattern(['...a...', '.......', '...a...', 'a.aWa.a', '...a...', '.......', '...a...'], 0, 0, { a: C.LIMEL, W: C.WHITE });
  return b;
}

/** Bouncing marker over today's plot. */
export function drawMarker(): Buf {
  const b = new Buf(11, 12);
  b.pattern(['aaaaaaaaa', 'abbbbbbbc', 'abbbbbbbc', '.cbbbbbc.', '..cbbbc..', '...cbc...', '....c....'], 1, 1, { a: C.LIMEL, b: C.LIME, c: C.LIMED });
  outline(b);
  return b;
}
