/** Icons, stamps and the booklet coil on a mock panel: node tools/pixel/decor.mjs <out.png> */
import fs from 'node:fs';
import { PNG } from 'pngjs';
import * as A from '../../src/world/art.ts';
import { drawNavIcon } from '../../src/world/icons.ts';
import { drawStamp, drawCoil, COIL_EDGE } from '../../src/world/decor.ts';

const out = process.argv[2];
const PAL = A.PAL_DAY.map(h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)));
const icons = ['timer', 'forest', 'ranks', 'me', 'leaf', 'hammer', 'cal', 'sprout', 'wilt', 'star', 'gear', 'cup', 'book', 'scroll', 'squad'];
const S = 4;
const W = 1500, H = 900;
const p = new PNG({ width: W, height: H });
const put = (x, y, rgb) => { if (x < 0 || y < 0 || x >= W || y >= H) return; const i = (y * W + x) * 4; p.data[i] = rgb[0]; p.data[i + 1] = rgb[1]; p.data[i + 2] = rgb[2]; p.data[i + 3] = 255; };
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) put(x, y, y < 450 ? [238, 237, 227] : [17, 30, 120]);
const blit = (b, ox, oy, s) => { for (let y = 0; y < b.h * s; y++) for (let x = 0; x < b.w * s; x++) { const c = b.px[Math.floor(y / s) * b.w + Math.floor(x / s)]; if (c) put(ox + x, oy + y, PAL[c]); } };
icons.forEach((n, k) => blit(drawNavIcon(n), 10 + k * 96, 10, S));
icons.forEach((n, k) => blit(drawStamp(n, ['paper', 'lime', 'cobalt'][k % 3]), 10 + k * 96, 100, 3));
icons.forEach((n, k) => blit(drawStamp(n), 10 + k * 96, 200, 2));
// mock booklet panel at scale 3 on the dark half
const s = 3, px0 = 40, py0 = 560, pw = 600, ph = 240;
for (let y = 0; y < ph; y++) for (let x = 0; x < pw; x++) put(px0 + x, py0 + y, x < 3 || y < 3 || x >= pw - 3 || y >= ph - 3 ? [13, 13, 20] : [238, 237, 227]);
const coil = drawCoil();
for (let x = px0 + 18; x + coil.w * s < px0 + pw - 12; x += coil.w * s) blit(coil, x, py0 - COIL_EDGE * s, s);
blit(coil, 700, 520, 10);
fs.writeFileSync(out, PNG.sync.write(p));
