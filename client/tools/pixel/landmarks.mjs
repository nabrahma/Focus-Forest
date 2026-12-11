/**
 * Contact sheet of the landmark props, each standing on a grass tile next to a
 * full-grown oak for scale, day and night:
 *   node tools/pixel/landmarks.mjs <out.png> [zoom]
 */
import fs from 'node:fs';
import { PNG } from 'pngjs';
import * as A from '../../src/world/art.ts';
import * as LM from '../../src/world/landmarks.ts';

const out = process.argv[2] || 'landmarks.png';
const Z = Number(process.argv[3] || 5);
const rgb = pal => pal.map(h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)));
const DAY = rgb(A.PAL_DAY), NIGHT = rgb(A.PAL_NIGHT);

const props = [
  ['cabin', LM.drawCabin()],
  ['sign', LM.drawSign()],
  ['lantern', LM.drawLantern()],
  ['bench', LM.drawBench()],
  ['gate', LM.drawGate()],
];
const oak = A.drawTree({ species: 'oak', stage: 4, glow: 0, seed: 7 });
const CELL_W = 96, CELL_H = 80;
const W = CELL_W * props.length, H = CELL_H * 2;
const img = new Uint8Array(W * H); // palette indices, 0 = sky

function blit(b, x, y) {
  for (let j = 0; j < b.h; j++)
    for (let i = 0; i < b.w; i++) {
      const c = b.px[j * b.w + i];
      const X = x + i, Y = y + j;
      if (c && X >= 0 && Y >= 0 && X < W && Y < H) img[Y * W + X] = c;
    }
}
function tile(cx, cy) {
  // a 64x32 grass diamond (2x2 tiles), lit edge at the back
  for (let y = -16; y <= 16; y++)
    for (let x = -32; x < 32; x++) {
      if (Math.abs(x + 0.5) / 32 + Math.abs(y) / 16 > 1) continue;
      img[(cy + y) * W + cx + x] = A.bayer(x, y) > 0.8 ? A.C.LIMEL : A.C.LIME;
    }
}
props.forEach(([, b], k) => {
  for (const row of [0, 1]) {
    const cx = k * CELL_W + 40, cy = row * CELL_H + 58;
    tile(cx, cy);
    blit(oak, cx + 30 - (oak.ax ?? 24), cy - 6 - (oak.ay ?? 55));
    blit(b, cx - (b.ax ?? 0), cy + 2 - (b.ay ?? 0));
  }
});

const p = new PNG({ width: W * Z, height: H * Z });
for (let y = 0; y < H * Z; y++)
  for (let x = 0; x < W * Z; x++) {
    const Y = Math.floor(y / Z), X = Math.floor(x / Z);
    const pal = Y >= CELL_H ? NIGHT : DAY;
    const [r, g, b] = pal[img[Y * W + X] || A.C.SKY];
    const i = (y * p.width + x) * 4;
    p.data[i] = r; p.data[i + 1] = g; p.data[i + 2] = b; p.data[i + 3] = 255;
  }
fs.writeFileSync(out, PNG.sync.write(p));
console.log('wrote', out);
