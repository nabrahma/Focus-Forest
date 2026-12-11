/** Landmark props alone, big, on paper: node tools/pixel/props-zoom.mjs <out.png> [zoom] */
import fs from 'node:fs';
import { PNG } from 'pngjs';
import * as A from '../../src/world/art.ts';
import * as LM from '../../src/world/landmarks.ts';

const out = process.argv[2];
const Z = Number(process.argv[3] || 8);
const PAL = A.PAL_DAY.map(h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)));
const sprites = [LM.drawCabin(), LM.drawSign(), LM.drawLantern(), LM.drawBench(), LM.drawGate(), LM.drawWell(), LM.drawFence('x'), LM.drawFence('y')];
const W = sprites.reduce((s, b) => s + b.w + 4, 4), H = Math.max(...sprites.map(b => b.h)) + 8;
const p = new PNG({ width: W * Z, height: H * Z });
let x0 = 4;
const cell = new Uint8Array(W * H);
for (const b of sprites) {
  for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) if (b.px[y * b.w + x]) cell[(y + 4) * W + x0 + x] = b.px[y * b.w + x];
  x0 += b.w + 4;
}
for (let y = 0; y < H * Z; y++)
  for (let x = 0; x < W * Z; x++) {
    const c = cell[Math.floor(y / Z) * W + Math.floor(x / Z)];
    const [r, g, bb] = c ? PAL[c] : [120, 150, 255];
    const i = (y * p.width + x) * 4;
    p.data[i] = r; p.data[i + 1] = g; p.data[i + 2] = bb; p.data[i + 3] = 255;
  }
fs.writeFileSync(out, PNG.sync.write(p));
