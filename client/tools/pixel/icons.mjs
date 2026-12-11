/** Menu icons and the logo at 1x, 2x, 3x on paper and ink: node tools/pixel/icons.mjs <out.png> */
import fs from 'node:fs';
import { PNG } from 'pngjs';
import * as A from '../../src/world/art.ts';
import { drawNavIcon } from '../../src/world/icons.ts';
import { drawLogo } from '../../src/world/logo.ts';

const out = process.argv[2];
const PAL = A.PAL_DAY.map(h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)));
const sprites = [...['timer', 'forest', 'ranks', 'me', 'flame', 'flame-cold', 'leaf', 'hammer'].map(drawNavIcon), drawLogo()];
const scales = [1, 2, 4];
const pad = 8;
const rowH = s => Math.max(...sprites.map(b => b.h)) * s + pad;
const W = sprites.reduce((w, b) => w + b.w * 4 + pad, pad);
const H = scales.reduce((h, s) => h + rowH(s), pad) * 2;
const p = new PNG({ width: W, height: H });
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const [r, g, b] = y < H / 2 ? [238, 237, 227] : [13, 13, 20];
  const i = (y * W + x) * 4; p.data[i] = r; p.data[i + 1] = g; p.data[i + 2] = b; p.data[i + 3] = 255;
}
for (const half of [0, 1]) {
  let oy = pad + half * (H / 2);
  for (const s of scales) {
    let ox = pad;
    for (const b of sprites) {
      for (let y = 0; y < b.h * s; y++) for (let x = 0; x < b.w * s; x++) {
        const c = b.px[Math.floor(y / s) * b.w + Math.floor(x / s)];
        if (!c) continue;
        const [r, g, bb] = PAL[c];
        const i = ((oy + y) * W + ox + x) * 4; p.data[i] = r; p.data[i + 1] = g; p.data[i + 2] = bb;
      }
      ox += b.w * 4 + pad;
    }
    oy += rowH(s);
  }
}
fs.writeFileSync(out, PNG.sync.write(p));
