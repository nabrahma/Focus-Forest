/**
 * Writes the static pixel assets — app icons and the boot-splash sprite —
 * from the same art code the app draws its world with (src/world/art.ts):
 *
 *   node tools/pixel/generate.mjs
 *
 * Everything else (trees, the island, cards) is drawn live in the browser.
 * Needs Node 22.18+ (runs the .ts art module directly).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PNG } from 'pngjs';
import * as A from '../../src/world/art.ts';
import * as W from '../../src/world/world.ts';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PUB = path.resolve(HERE, '../../public');
const PAL = A.PAL_DAY.map(h => [1, 3, 5, 7].map(i => parseInt(h.slice(i, i + 2) || 'ff', 16)));

function toPNG(buf, scale = 1) {
  const p = new PNG({ width: buf.w * scale, height: buf.h * scale });
  for (let y = 0; y < p.height; y++)
    for (let x = 0; x < p.width; x++) {
      const c = buf.px[Math.floor(y / scale) * buf.w + Math.floor(x / scale)];
      const i = (y * p.width + x) * 4;
      if (!c) continue;
      const [r, g, b] = PAL[c];
      p.data[i] = r; p.data[i + 1] = g; p.data[i + 2] = b; p.data[i + 3] = 255;
    }
  return PNG.sync.write(p);
}

// The island chunk with a full blossoming oak — the brand image.
const day = { date: '2026-01-01', stage: 4, glow: 0, sessions: 4, bare: false };
const chunk = W.composeScene(W.buildDiorama(day, 'icon')).buf;
// small icons: one tile, so the tree stays big enough to read
const tile = W.composeScene(W.buildDiorama(day, 'icon', false, 1)).buf;

/**
 * Icon: cobalt blueprint tile with lime grid and the island chunk, drawn at
 * 1 art px per `px` device pixels. Maskable keeps the art in the 80% safe zone.
 */
function icon(size, { maskable = false, rounded = true } = {}) {
  const subject = size < 300 ? tile : chunk;
  const art = Math.max(1, Math.floor((size * (maskable ? 0.66 : 0.8)) / Math.max(subject.w, subject.h)));
  const b = new A.Buf(size, size);
  const r = rounded && !maskable ? Math.round(size * 0.16) : 0;
  const border = maskable ? 0 : Math.max(2, Math.round(size / 40));
  const cell = Math.max(4, Math.round(size / 8));
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const dx = Math.max(r - x, x - (size - 1 - r), 0);
      const dy = Math.max(r - y, y - (size - 1 - r), 0);
      const d = Math.hypot(dx, dy);
      if (d > r && r) continue;
      const edge = border && (x < border || y < border || x >= size - border || y >= size - border || (r && d > r - border));
      const grid = (x % cell === Math.floor(cell / 2)) || (y % cell === Math.floor(cell / 2));
      b.px[y * size + x] = edge ? A.C.INK : grid ? A.C.GRID : A.C.SKY;
    }
  const ox = Math.round((size - subject.w * art) / 2);
  const oy = Math.round((size - subject.h * art) / 2 + size * 0.02);
  for (let y = 0; y < subject.h * art; y++)
    for (let x = 0; x < subject.w * art; x++) {
      const c = subject.px[Math.floor(y / art) * subject.w + Math.floor(x / art)];
      if (c) b.set(ox + x, oy + y, c);
    }
  return b;
}

fs.writeFileSync(path.join(PUB, 'icon-192.png'), toPNG(icon(192)));
fs.writeFileSync(path.join(PUB, 'icon-512.png'), toPNG(icon(512)));
fs.writeFileSync(path.join(PUB, 'icon-maskable-512.png'), toPNG(icon(512, { maskable: true })));
fs.writeFileSync(path.join(PUB, 'apple-touch-icon.png'), toPNG(icon(180, { maskable: true })));
fs.writeFileSync(path.join(PUB, 'favicon.png'), toPNG(icon(64)));

// Boot splash art: the island chunk at 1×, scaled by CSS.
fs.mkdirSync(path.join(PUB, 'sprites'), { recursive: true });
fs.writeFileSync(path.join(PUB, 'sprites', 'island.png'), toPNG(chunk));
console.log(`icons + sprites/island.png (${chunk.w}×${chunk.h}) → public/`);
