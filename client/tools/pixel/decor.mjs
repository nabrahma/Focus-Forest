/** Icons, stamps and the booklet coil on a mock panel: node tools/pixel/decor.mjs <out.png> */
import fs from 'node:fs';
import { PNG } from 'pngjs';
import * as A from '../../src/world/art.ts';
import { drawNavIcon } from '../../src/world/icons.ts';
import { drawStamp, drawCoil, COIL_EDGE, drawTape, drawClip, drawScrew, drawTail, drawAwning, drawBunting } from '../../src/world/decor.ts';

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
const panel = (x0, y0, w, h) => { for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) put(x0 + x, y0 + y, x < 3 || y < 3 || x >= w - 3 || y >= h - 3 ? [13, 13, 20] : [238, 237, 227]); };
// tape corners
panel(700, 520, 300, 120);
blit(drawTape(), 700 - 36, 520 - 18, 3);
blit(A.flipX(drawTape()), 1000 - 42, 520 - 18, 3);
// clip
panel(1050, 520, 400, 120);
blit(drawClip(), 1050 + 200 - 27, 520 - 24, 3);
// awning
panel(700, 700, 360, 150);
blit(drawAwning(120), 700, 700, 3);
// bunting + screws + tail
panel(1100, 680, 360, 170);
blit(drawBunting(116), 1103, 683, 3);
for (const [sx, sy] of [[1106, 820], [1436, 820]]) blit(drawScrew(), sx, sy, 2);
panel(40, 300, 300, 100);
blit(drawTail(), 40 - 18, 340, 3);
blit(drawTape(), 400, 300, 8);
blit(drawClip(), 560, 290, 6);
fs.writeFileSync(out, PNG.sync.write(p));
