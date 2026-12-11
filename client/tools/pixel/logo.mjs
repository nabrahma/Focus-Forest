/** The logo at 1x, 2x, 4x and 10x, on paper and on cobalt: node tools/pixel/logo.mjs <out.png> */
import fs from 'node:fs';
import { PNG } from 'pngjs';
import * as A from '../../src/world/art.ts';
import { drawLogo } from '../../src/world/logo.ts';

const out = process.argv[2];
const PAL = A.PAL_DAY.map(h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)));
const logo = drawLogo();
const scales = [1, 2, 4, 10];
const pad = 12;
const W = scales.reduce((s, k) => s + logo.w * k + pad, pad);
const H = (logo.h * 10 + pad * 2) * 2;
const p = new PNG({ width: W, height: H });
const bgs = [[238, 237, 227], [34, 68, 242]];
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const [r, g, b] = bgs[y < H / 2 ? 0 : 1];
  const i = (y * W + x) * 4; p.data[i] = r; p.data[i + 1] = g; p.data[i + 2] = b; p.data[i + 3] = 255;
}
for (const [row, oy] of [[0, pad], [1, H / 2 + pad]]) {
  let ox = pad;
  for (const k of scales) {
    for (let y = 0; y < logo.h * k; y++) for (let x = 0; x < logo.w * k; x++) {
      const c = logo.px[Math.floor(y / k) * logo.w + Math.floor(x / k)];
      if (!c) continue;
      const [r, g, b] = PAL[c];
      const i = ((oy + y) * W + ox + x) * 4; p.data[i] = r; p.data[i + 1] = g; p.data[i + 2] = b;
    }
    ox += logo.w * k + pad;
  }
}
fs.writeFileSync(out, PNG.sync.write(p));
