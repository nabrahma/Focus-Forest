/**
 * FocusForest pixel-art generator.
 *
 * Builds every tree sprite procedurally so the art is reproducible, consistent
 * across stages, and editable as code:
 *
 *   node tools/pixel/generate.mjs            → public/sprites/*.png
 *   node tools/pixel/generate.mjs --preview <dir>   also writes an upscaled contact sheet
 *
 * Palette: "Resurrect 64" by Kerrie Lake (lospec.com/palette-list/resurrect-64).
 * Every pixel comes from it, which is what keeps the set coherent.
 *
 * Techniques (standard pixel-art practice, done by rule instead of by hand):
 *  - foliage = many small leaf clumps, each lit as its own sphere, inside one
 *    big lit volume → the clustered "leaf ball" look instead of a flat blob
 *  - one light source (top-left) shared by canopy, trunk and ground
 *  - coloured sel-out: interior edges use the ramp's darkest hue, not black
 *  - a 1px dark outline around the whole silhouette, so sprites read on any UI
 *  - single orphan pixels are cleaned up so shading stays in clusters
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PNG } from "pngjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(HERE, "../../public/sprites");

// ── Palette (Resurrect 64) ───────────────────────────────────────────────────
const C = {
  ink: "2e222f",
  plum: "45293f",
  wine: "7a3045",
  rust: "9e4539",
  clay: "cd683d",
  tan: "e6904e",
  sand: "fbb954",
  // greens (teal-leaning, very Resurrect)
  g0: "165a4c",
  g1: "239063",
  g2: "1ebc73",
  g3: "91db69",
  g4: "cddf6c",
  // gold
  o0: "cd683d",
  o1: "f79617",
  o2: "f9c22b",
  o3: "fbff86",
  // dry / withered
  w0: "45293f",
  w1: "694f62",
  w2: "966c6c",
  w3: "ab947a",
  // fruit
  f0: "c32454",
  f1: "f04f78",
  f2: "fca790",
  // misc
  white: "ffffff",
  mint: "8ff8e2",
};

// ── Utilities ────────────────────────────────────────────────────────────────
function mulberry32(seed) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

class Canvas {
  constructor(w, h) {
    this.w = w;
    this.h = h;
    this.px = new Array(w * h).fill(null);
  }
  in(x, y) {
    return x >= 0 && y >= 0 && x < this.w && y < this.h;
  }
  get(x, y) {
    return this.in(x, y) ? this.px[y * this.w + x] : null;
  }
  set(x, y, c) {
    if (this.in(x, y)) this.px[y * this.w + x] = c;
  }
  clone() {
    const c = new Canvas(this.w, this.h);
    c.px = [...this.px];
    return c;
  }
}

const BAYER = [
  [0, 2],
  [3, 1],
];

/** Pick a ramp colour for value v∈[0,1]; dithers only in a thin band around each step. */
function ramp(colors, v, x, y, ditherBand = 0.06) {
  const n = colors.length;
  const f = Math.max(0, Math.min(0.9999, v)) * n;
  let i = Math.floor(f);
  const frac = f - i;
  if (ditherBand > 0 && i < n - 1 && frac > 1 - ditherBand) {
    const threshold = (BAYER[y & 1][x & 1] + 0.5) / 4;
    if ((frac - (1 - ditherBand)) / ditherBand > threshold) i += 1;
  }
  return colors[Math.min(n - 1, i)];
}

const LIGHT = (() => {
  const v = [-0.55, -0.75, 0.55];
  const l = Math.hypot(...v);
  return v.map((a) => a / l);
})();

function sphereLight(nx, ny) {
  const d = nx * nx + ny * ny;
  const nz = Math.sqrt(Math.max(0, 1 - d));
  return Math.max(0, nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]);
}

// ── Ground mound ─────────────────────────────────────────────────────────────
function drawMound(cv, { cx, baseY, w, h, dry = false, bare = false, rand }) {
  const rx = w / 2;
  const ry = h / 2;
  const thick = 3;
  const dirt = [C.plum, C.wine, C.rust];
  const grass = dry ? [C.w1, C.w2, C.w3, C.sand] : bare ? [C.wine, C.rust, C.clay, C.tan] : [C.g0, C.g1, C.g2, C.g3];

  // Dirt side (the ellipse pushed down by `thick`), lit from the left.
  for (let y = Math.floor(baseY - ry); y <= Math.ceil(baseY + ry + thick); y++) {
    for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const dx = (x + 0.5 - cx) / rx;
      const dy = (y + 0.5 - (baseY + thick)) / ry;
      if (dx * dx + dy * dy <= 1 && y > baseY) cv.set(x, y, ramp(dirt, 0.55 - dx * 0.45, x, y, 0));
    }
  }
  // Top surface: clean bands — bright back rim, body, darker front-right rim.
  for (let y = Math.floor(baseY - ry); y <= Math.ceil(baseY + ry); y++) {
    for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const dx = (x + 0.5 - cx) / rx;
      const dy = (y + 0.5 - baseY) / ry;
      const d = dx * dx + dy * dy;
      if (d > 1) continue;
      let v = 0.6 - dx * 0.18 - dy * 0.12;
      if (d > 0.72 && dy > -0.1) v -= 0.22; // front rim
      if (d > 0.6 && dy < -0.35) v += 0.25; // back rim catches the light
      cv.set(x, y, ramp(grass, v, x, y, 0));
    }
  }
  if (bare) {
    // Bare soil: two pebbles and a short crack.
    for (const [ox, oy] of [[-6, -1], [5, 1]]) {
      cv.set(cx + ox, baseY + oy, C.w3);
      cv.set(cx + ox + 1, baseY + oy, C.w2);
    }
    [[-2, 0], [-1, 1], [0, 1], [1, 0], [2, 1]].forEach(([ox, oy]) => cv.set(cx + ox, baseY + oy, C.wine));
    return;
  }
  // Grass tufts: small hand-shaped blades, spread evenly, never on the rim.
  const blades = dry ? [C.w2, C.w3] : [C.g2, C.g3];
  const n = Math.max(2, Math.round(w / 9));
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const x = Math.round(cx - rx * 0.75 + t * rx * 1.5 + (rand() - 0.5) * 3);
    const y = Math.round(baseY - ry * 0.15 + (i % 2) * ry * 0.45);
    cv.set(x, y, blades[0]);
    cv.set(x, y - 1, blades[1]);
    cv.set(x + 2, y, blades[0]);
    cv.set(x + 2, y - 1, blades[1]);
    cv.set(x + 1, y, blades[0]);
    if (!dry && i % 2 === 0) cv.set(x + 1, y - 2, C.g4);
  }
}

// ── Trunk & branches ─────────────────────────────────────────────────────────
function drawTrunk(cv, { cx, baseY, height, baseW, topW, ramp: bark, branches = [], roots = true }) {
  for (let i = 0; i < height; i++) {
    const y = baseY - i;
    const t = i / Math.max(1, height - 1);
    let w = Math.round(baseW + (topW - baseW) * t);
    if (roots && i === 0) w += 2; // root flare
    const left = Math.round(cx - w / 2);
    for (let k = 0; k < w; k++) {
      // left edge catches the light, right third in shadow
      const u = w === 1 ? 0.5 : k / (w - 1);
      let col = u < 0.25 ? bark[3] : u < 0.6 ? bark[2] : bark[1];
      if (w >= 4 && k === w - 1) col = bark[0];
      // a knot every few rows, offset so it reads as texture, not stripes
      if (w >= 4 && k === Math.floor(w / 2) && i % 6 === 3) col = bark[1];
      cv.set(left + k, y, col);
    }
  }
  for (const b of branches) {
    let x = b.x;
    let y = b.y;
    for (let s = 0; s < b.len; s++) {
      cv.set(Math.round(x), Math.round(y), bark[2]);
      if (b.thick) cv.set(Math.round(x), Math.round(y) + 1, bark[1]);
      x += b.dx;
      y += b.dy;
    }
  }
}

// ── Canopy ───────────────────────────────────────────────────────────────────
/**
 * Fills an elliptical canopy volume with leaf clumps and shades each pixel from
 * its clump's sphere and the canopy's overall sphere.
 */
function drawCanopy(cv, { cx, cy, rx, ry, clumpR, count, colors, rand, fruit = 0, flatBottom = 0.45 }) {
  // Poisson-style placement: clumps keep a minimum spacing, so each one reads
  // as its own leaf ball instead of merging into a blob.
  const clumps = [];
  const minDist = clumpR * 0.95;
  let guard = 0;
  while (clumps.length < count && guard++ < 20000) {
    const a = rand() * Math.PI * 2;
    const rr = Math.sqrt(rand());
    const x = cx + Math.cos(a) * rx * rr;
    let y = cy + Math.sin(a) * ry * rr;
    if (y > cy + ry * flatBottom) continue; // flatter underside
    if (clumps.some((c) => Math.hypot(c.x - x, c.y - y) < minDist)) continue;
    clumps.push({ x, y, r: clumpR * (0.85 + rand() * 0.3) });
  }
  // Fill any hole at the centre so the crown is solid.
  clumps.push({ x: cx, y: cy + ry * 0.1, r: clumpR * 1.3 });
  // Draw order: back (top) to front (bottom); slight left bias reads as depth.
  clumps.sort((a, b) => a.y + a.x * 0.15 - (b.y + b.x * 0.15));

  const owner = new Map();
  const pad = Math.ceil(clumpR * 1.6);
  for (let y = Math.floor(cy - ry) - pad; y <= Math.ceil(cy + ry) + pad; y++) {
    for (let x = Math.floor(cx - rx) - pad; x <= Math.ceil(cx + rx) + pad; x++) {
      for (let i = clumps.length - 1; i >= 0; i--) {
        const c = clumps[i];
        const dx = x + 0.5 - c.x;
        const dy = y + 0.5 - c.y;
        if (dx * dx + dy * dy <= c.r * c.r) {
          owner.set(y * cv.w + x, i);
          break;
        }
      }
    }
  }
  const own = (x, y) => owner.get(y * cv.w + x);
  const isLeaf = (x, y) => owner.has(y * cv.w + x);

  for (const [key, i] of owner) {
    const x = key % cv.w;
    const y = Math.floor(key / cv.w);
    const c = clumps[i];
    const local = sphereLight((x + 0.5 - c.x) / c.r, (y + 0.5 - c.y) / c.r);
    const global = sphereLight(
      Math.max(-1, Math.min(1, (x + 0.5 - cx) / (rx + clumpR))),
      Math.max(-1, Math.min(1, (y + 0.5 - cy) / (ry + clumpR)))
    );
    let v = 0.45 * local + 0.7 * global - 0.13;
    // Cast shadow: a clump in front (higher index) just below or right of this
    // pixel shades it — this is what separates the leaf balls.
    for (const [dx, dy] of [[0, 1], [0, 2], [1, 1]]) {
      const o = own(x + dx, y + dy);
      if (o !== undefined && o > i) {
        v -= dy === 1 && dx === 0 ? 0.3 : 0.15;
        break;
      }
    }
    cv.set(x, y, ramp(colors, v, x, y, 0));
  }

  // Coloured sel-out on the lower/right silhouette.
  for (const key of owner.keys()) {
    const x = key % cv.w;
    const y = Math.floor(key / cv.w);
    if (!isLeaf(x, y + 1) || (!isLeaf(x + 1, y) && y > cy - ry * 0.3)) cv.set(x, y, colors[0]);
  }

  // Highlight arcs on the clumps facing the light (top-left of the crown).
  const n = colors.length;
  const lit = clumps.filter((c) => c.x - cx < rx * 0.3 && c.y - cy < -ry * 0.3);
  for (const c of lit) {
    const r = c.r * 0.5;
    for (let a = Math.PI * 1.15; a <= Math.PI * 1.38; a += 0.12) {
      const gx = Math.round(c.x + Math.cos(a) * r);
      const gy = Math.round(c.y + Math.sin(a) * r);
      if (own(gx, gy) === clumps.indexOf(c)) cv.set(gx, gy, colors[n - 1]);
    }
  }

  // Fruit: 2×2 berries with a highlight pixel, on the canopy's lit half.
  const placed = [];
  let tries = 0;
  while (placed.length < fruit && tries++ < 600) {
    const x = Math.round(cx - rx * 0.7 + rand() * rx * 1.4);
    const y = Math.round(cy - ry * 0.5 + rand() * ry * 0.9);
    const ok =
      isLeaf(x - 1, y - 1) && isLeaf(x + 2, y + 2) && isLeaf(x - 1, y + 2) && isLeaf(x + 2, y - 1) &&
      placed.every((p) => Math.abs(p.x - x) + Math.abs(p.y - y) > 7);
    if (!ok) continue;
    placed.push({ x, y });
    cv.set(x + 1, y, C.f1);
    cv.set(x, y + 1, C.f1);
    cv.set(x + 1, y + 1, C.f0);
    cv.set(x, y, C.f2);
  }
  return { isLeaf };
}

// ── Finishing passes ─────────────────────────────────────────────────────────
/** Replace isolated single pixels with their most common neighbour colour. */
function cleanOrphans(cv, protect = new Set()) {
  const out = cv.clone();
  for (let y = 0; y < cv.h; y++) {
    for (let x = 0; x < cv.w; x++) {
      const c = cv.get(x, y);
      if (!c || protect.has(c)) continue;
      const ns = [cv.get(x - 1, y), cv.get(x + 1, y), cv.get(x, y - 1), cv.get(x, y + 1)];
      if (ns.some((n) => n === c) || ns.some((n) => !n)) continue;
      const counts = {};
      for (const n of ns) counts[n] = (counts[n] ?? 0) + 1;
      out.set(x, y, Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0]);
    }
  }
  cv.px = out.px;
}

/** 1px outline around the whole silhouette (4-neighbourhood, so corners stay clean). */
function outline(cv, color = C.ink) {
  const add = [];
  for (let y = 0; y < cv.h; y++) {
    for (let x = 0; x < cv.w; x++) {
      if (cv.get(x, y)) continue;
      if (cv.get(x - 1, y) || cv.get(x + 1, y) || cv.get(x, y - 1) || cv.get(x, y + 1)) add.push([x, y]);
    }
  }
  for (const [x, y] of add) cv.set(x, y, color);
}

function sparkle(cv, x, y, big = false) {
  const col = C.o3;
  cv.set(x, y, C.white);
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) cv.set(x + dx, y + dy, col);
  if (big) for (const [dx, dy] of [[2, 0], [-2, 0], [0, 2], [0, -2]]) cv.set(x + dx, y + dy, C.o2);
}

// ── Sprite recipes ───────────────────────────────────────────────────────────
const W = 64;
const H = 64;
const BASE_Y = 55; // where trunks meet the mound
const CX = 32;

const LEAVES = [C.g0, C.g1, C.g2, C.g3, C.g4];
const GOLD = [C.o0, C.o1, C.o2, C.o3];
const BARK = [C.plum, C.wine, C.rust, C.clay];
const DRY_BARK = [C.w0, C.w1, C.w2, C.w3];

function sprout(cv, { leaves, rand }) {
  // stem
  for (let i = 0; i < 9; i++) cv.set(CX + (i > 5 ? 1 : 0), BASE_Y - 1 - i, i < 3 ? C.g1 : C.g2);
  // two leaves, hand-shaped
  const leafL = ["..##", ".###", "####", "##.."];
  const leafR = ["##..", "###.", "####", "..##"];
  const put = (shape, ox, oy, lit) =>
    shape.forEach((row, y) =>
      [...row].forEach((ch, x) => {
        if (ch === "#") cv.set(ox + x, oy + y, y === 0 || x === 0 ? leaves[lit ? 3 : 2] : leaves[lit ? 2 : 1]);
      })
    );
  put(leafL, CX - 4, BASE_Y - 12, true);
  put(leafR, CX + 2, BASE_Y - 10, false);
  cv.set(CX - 3, BASE_Y - 11, leaves[4]);
  void rand;
}

function buildTree(stage, { golden = false, withered = false, mound = true, seed = 7 } = {}) {
  const rand = mulberry32(seed * 97 + stage * 13 + (golden ? 5 : 0));
  const cv = new Canvas(W, H);
  const leaves = golden ? GOLD : LEAVES;
  const bark = withered ? DRY_BARK : BARK;

  const moundW = [26, 28, 32, 40, 48][stage];
  if (mound) {
    drawMound(cv, { cx: CX, baseY: BASE_Y + 2, w: moundW, h: 9, dry: withered, bare: stage === 0 && !withered, rand: mulberry32(seed + stage) });
  }

  if (stage === 0 && !withered) {
    // seed half-buried in the soil
    cv.set(CX - 1, BASE_Y + 1, C.tan);
    cv.set(CX, BASE_Y + 1, C.clay);
    cv.set(CX - 1, BASE_Y + 2, C.clay);
    cv.set(CX, BASE_Y + 2, C.rust);
    cv.set(CX - 2, BASE_Y + 1, C.sand);
  } else if (stage === 1 && !withered) {
    sprout(cv, { leaves, rand });
  } else if (withered) {
    const h = [8, 10, 16, 24, 30][stage];
    drawTrunk(cv, {
      cx: CX, baseY: BASE_Y, height: h, baseW: Math.max(2, stage), topW: 1, ramp: bark,
      branches: stage >= 2 ? [
        { x: CX, y: BASE_Y - h * 0.6, dx: -0.9, dy: -0.7, len: 4 + stage * 2 },
        { x: CX + 1, y: BASE_Y - h * 0.75, dx: 1, dy: -0.6, len: 3 + stage * 2 },
        { x: CX - 3, y: BASE_Y - h * 0.6 - 4, dx: -0.4, dy: -1, len: 2 + stage },
      ] : [],
    });
    // a few dead leaves on the ground
    for (let i = 0; i < 3 + stage; i++) {
      const x = CX - moundW / 2 + 4 + Math.floor(rand() * (moundW - 8));
      cv.set(x, BASE_Y + 1 + Math.floor(rand() * 3), rand() > 0.5 ? C.clay : C.tan);
    }
  } else {
    const spec = {
      2: { trunkH: 13, baseW: 3, topW: 2, cy: BASE_Y - 19, rx: 7, ry: 6, clumpR: 4, count: 6, fruit: 0 },
      3: { trunkH: 18, baseW: 4, topW: 3, cy: BASE_Y - 27, rx: 11, ry: 9, clumpR: 5, count: 10, fruit: 0 },
      4: { trunkH: 22, baseW: 6, topW: 4, cy: BASE_Y - 33, rx: 17, ry: 13, clumpR: 6, count: 16, fruit: golden ? 0 : 6 },
    }[stage];
    // The trunk runs up into the crown, so there is no gap between the forks
    // and the leaves for the outline pass to turn into a dark hole.
    const crownBottom = spec.cy + spec.ry * 0.45;
    drawTrunk(cv, {
      cx: CX, baseY: BASE_Y, height: BASE_Y - Math.round(spec.cy), baseW: spec.baseW, topW: spec.topW, ramp: bark,
      branches: stage >= 3 ? [
        { x: CX - 2, y: crownBottom + 1, dx: -1, dy: -1, len: 3, thick: stage === 4 },
        { x: CX + 2, y: crownBottom + 1, dx: 1, dy: -1, len: 3, thick: stage === 4 },
      ] : [],
    });
    const { isLeaf } = drawCanopy(cv, { cx: CX, cy: spec.cy, rx: spec.rx, ry: spec.ry, clumpR: spec.clumpR, count: spec.count, colors: leaves, rand, fruit: spec.fruit });
    // Contact shadow: the crown shades the top of the trunk.
    for (let x = CX - 4; x <= CX + 4; x++) {
      for (let y = Math.round(crownBottom) - 2; y < BASE_Y - 2; y++) {
        if (isLeaf(x, y)) continue;
        if (isLeaf(x, y - 1) || isLeaf(x, y - 2)) {
          const c = cv.get(x, y);
          if (c && bark.includes(c)) cv.set(x, y, isLeaf(x, y - 1) ? bark[0] : bark[1]);
        }
      }
    }
  }

  cleanOrphans(cv, new Set([C.g4, C.o3, C.f2, C.f1, C.f0, C.white, C.sand, C.tan]));
  outline(cv);

  if (golden && stage >= 2) {
    const r = mulberry32(seed + 99);
    const pts = { 2: [[CX + 10, BASE_Y - 26], [CX - 10, BASE_Y - 14]], 3: [[CX + 15, BASE_Y - 37], [CX - 15, BASE_Y - 22], [CX + 3, BASE_Y - 43]], 4: [[CX + 22, BASE_Y - 44], [CX - 23, BASE_Y - 26], [CX + 5, BASE_Y - 52], [CX - 13, BASE_Y - 49]] }[stage];
    pts.forEach(([x, y], i) => sparkle(cv, x, y, i === 0 || r() > 0.7));
  }
  return cv;
}

// ── Mini sprites (16×16, hand-drawn) ─────────────────────────────────────────
// For dense views (month calendar). Drawn by hand rather than downscaled: a
// 2× nearest-neighbour shrink of the 64px art would drop its outlines.
// o outline · d/m/l/h leaf ramp dark→light · t/b trunk · g/G mound · r/R dirt
const MINI = {
  0: [
    "................", "................", "................", "................",
    "................", "................", "................", "................",
    "................", "................", "................", "................",
    ".......ob.......", "....oooRbooo....", "...orrrrrrrro...", "....oooooooo....",
  ],
  1: [
    "................", "................", "................", "................",
    "................", "................", "................", ".....oo.oo......",
    "....ohlohlo.....", ".....oolmo......", "......olo.......", "......olo.......",
    "....oooloooo....", "...oGGGGGGggo...", "....oooooooo....", "................",
  ],
  2: [
    "................", "................", "................", "................",
    "................", "......ooo.......", ".....ohllo......", "....ohllmmo.....",
    "....olllmdo.....", ".....ommdo......", "......obo.......", "......obo.......",
    ".....oobooo.....", "....oGGGGggo....", ".....oooooo.....", "................",
  ],
  3: [
    "................", "................", "......oooo......", "....oohhllo.....",
    "...ohllllllo....", "...olllllmmo....", "...ollllmmdo....", "....ommmmddo....",
    ".....oommoo.....", "......obto......", "......obto......", "......obto......",
    "....ooobtooo....", "...oGGGGGGggo...", "....oooooooo....", "................",
  ],
  4: [
    ".....oooooo.....", "...oohhllllo....", "..ohhllllllmo...", ".ohllllllllmmo..",
    ".ollllllllmmmo..", ".olllllllmmmdo..", ".ollllllmmmmdo..", "..ommmmmmmddo...",
    "...oommmdddoo...", ".....oobtoo.....", "......obto......", "......obto......",
    "....ooobtooo....", "...oGGGGGGggo...", "....oooooooo....", "................",
  ],
  bare: [
    "................", "................", "................", "................",
    "................", "................", "................", "................",
    "................", "................", "................", "................",
    "................", "....oooooooo....", "...orRrrRrrRo...", "....oooooooo....",
  ],
};

function buildMini(key, golden = false) {
  const leaf = golden ? { d: C.o0, m: C.o1, l: C.o2, h: C.o3 } : { d: C.g0, m: C.g1, l: C.g2, h: C.g3 };
  const map = { o: C.ink, ...leaf, t: C.wine, b: C.rust, g: C.g1, G: C.g2, r: C.w2, R: C.w1 };
  const cv = new Canvas(16, 16);
  MINI[key].forEach((row, y) => [...row].forEach((ch, x) => ch !== "." && map[ch] && cv.set(x, y, map[ch])));
  return cv;
}

// ── Output ───────────────────────────────────────────────────────────────────
function toPNG(cv, scale = 1) {
  const png = new PNG({ width: cv.w * scale, height: cv.h * scale });
  for (let y = 0; y < cv.h * scale; y++) {
    for (let x = 0; x < cv.w * scale; x++) {
      const c = cv.get(Math.floor(x / scale), Math.floor(y / scale));
      const i = (y * cv.w * scale + x) * 4;
      if (c) {
        png.data[i] = parseInt(c.slice(0, 2), 16);
        png.data[i + 1] = parseInt(c.slice(2, 4), 16);
        png.data[i + 2] = parseInt(c.slice(4, 6), 16);
        png.data[i + 3] = 255;
      }
    }
  }
  return PNG.sync.write(png);
}

function sheet(sprites, cols, bg = "12171a", scale = 6, pad = 4) {
  const rows = Math.ceil(sprites.length / cols);
  const cell = W + pad * 2;
  const cv = new Canvas(cols * cell, rows * cell);
  cv.px.fill(bg);
  sprites.forEach((s, i) => {
    const ox = (i % cols) * cell + pad;
    const oy = Math.floor(i / cols) * cell + pad;
    for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) {
      const c = s.get(x, y);
      if (c) cv.set(ox + x, oy + y, c);
    }
  });
  return toPNG(cv, scale);
}

const sprites = {};
for (let stage = 0; stage <= 4; stage++) {
  sprites[`tree-${stage}`] = buildTree(stage);
  if (stage >= 1) sprites[`tree-${stage}-gold`] = buildTree(stage, { golden: true });
}
sprites["tree-withered"] = buildTree(3, { withered: true });
sprites["tree-withered-small"] = buildTree(2, { withered: true });

for (const k of [0, 1, 2, 3, 4, "bare"]) {
  sprites[`mini-${k}`] = buildMini(k);
  if (typeof k === "number" && k >= 1) sprites[`mini-${k}-gold`] = buildMini(k, true);
}

fs.mkdirSync(OUT, { recursive: true });
for (const [name, cv] of Object.entries(sprites)) fs.writeFileSync(path.join(OUT, `${name}.png`), toPNG(cv));
console.log(`wrote ${Object.keys(sprites).length} sprites → ${path.relative(process.cwd(), OUT)}`);

// ── App icons (PWA, favicon) ─────────────────────────────────────────────────
// Mint tile with the full tree, nearest-neighbour scaled. The maskable variant
// keeps the tree inside the 80% safe zone that Android crops to.
function appIcon(size, { maskable = false } = {}) {
  const tree = sprites["tree-4"];
  const cv = new Canvas(size, size);
  cv.px.fill(maskable ? "30e1b9" : null);
  if (!maskable) {
    // rounded mint tile with an ink border
    const r = size * 0.18;
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const dx = Math.max(r - x, x - (size - 1 - r), 0);
      const dy = Math.max(r - y, y - (size - 1 - r), 0);
      const d = Math.hypot(dx, dy);
      if (d <= r) cv.set(x, y, d > r - size * 0.03 ? C.ink : "30e1b9");
    }
  }
  const scale = Math.floor((size * (maskable ? 0.62 : 0.78)) / 64);
  const ox = Math.round((size - 64 * scale) / 2);
  const oy = Math.round((size - 64 * scale) / 2 + size * 0.02);
  for (let y = 0; y < 64 * scale; y++) for (let x = 0; x < 64 * scale; x++) {
    const c = tree.get(Math.floor(x / scale), Math.floor(y / scale));
    if (c) cv.set(ox + x, oy + y, c);
  }
  return cv;
}
const ICON_OUT = path.resolve(HERE, "../../public");
fs.writeFileSync(path.join(ICON_OUT, "icon-192.png"), toPNG(appIcon(192)));
fs.writeFileSync(path.join(ICON_OUT, "icon-512.png"), toPNG(appIcon(512)));
fs.writeFileSync(path.join(ICON_OUT, "icon-maskable-512.png"), toPNG(appIcon(512, { maskable: true })));
fs.writeFileSync(path.join(ICON_OUT, "apple-touch-icon.png"), toPNG(appIcon(180, { maskable: true })));
fs.writeFileSync(path.join(ICON_OUT, "favicon.png"), toPNG(appIcon(64)));
console.log("wrote app icons → public/");

const previewAt = process.argv.indexOf("--preview");
if (previewAt !== -1) {
  const dir = process.argv[previewAt + 1];
  const order = ["tree-0", "tree-1", "tree-2", "tree-3", "tree-4", "tree-withered-small", "tree-1-gold", "tree-2-gold", "tree-3-gold", "tree-4-gold", "tree-withered"];
  fs.writeFileSync(path.join(dir, "sheet-dark.png"), sheet(order.map((k) => sprites[k]), 6));
  fs.writeFileSync(path.join(dir, "sheet-mint.png"), sheet(order.map((k) => sprites[k]), 6, "30e1b9"));
  fs.writeFileSync(path.join(dir, "tree-4-big.png"), toPNG(sprites["tree-4"], 10));
  const minis = ["mini-bare", "mini-0", "mini-1", "mini-2", "mini-3", "mini-4", "mini-1-gold", "mini-2-gold", "mini-3-gold", "mini-4-gold"].map((k) => sprites[k]);
  const strip = new Canvas(minis.length * 20, 20);
  strip.px.fill("12171a");
  minis.forEach((m, i) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const c = m.get(x, y); if (c) strip.set(i * 20 + 2 + x, 2 + y, c); } });
  fs.writeFileSync(path.join(dir, "minis.png"), toPNG(strip, 10));
  console.log(`preview → ${dir}`);
}
