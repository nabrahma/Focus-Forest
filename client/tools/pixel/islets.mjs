/** Every sleeping island, from asleep to whole, hazed on the sky: node tools/pixel/islets.mjs <out.png> [scale] */
import fs from 'node:fs';
import { PNG } from 'pngjs';
import * as A from '../../src/world/art.ts';
import { ISLETS, TIERS, drawBank, drawIslet } from '../../src/world/islets.ts';

const out = process.argv[2];
const S = Number(process.argv[3] ?? 2);
const PAL = A.PAL_DAY.map(h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)));
const SKY = PAL[A.C.SKY];
const lives = [0, 0.125, 0.5, 1];
const cw = 180, ch = 130;
const W = cw * lives.length * 3 * S, H = ch * Math.ceil(ISLETS.length / 3) * S;
const p = new PNG({ width: W, height: H });
for (let i = 0; i < W * H; i++) p.data.set([...SKY, 255], i * 4);
const blit = (b, ox, oy, k) => {
  for (let y = 0; y < b.h * S; y++) for (let x = 0; x < b.w * S; x++) {
    const c = b.px[Math.floor(y / S) * b.w + Math.floor(x / S)];
    const X = ox * S + x, Y = oy * S + y;
    if (c && X >= 0 && Y >= 0 && X < W && Y < H) p.data.set(PAL[c].map((v, n) => Math.round(v + (SKY[n] - v) * k)), (Y * W + X) * 4);
  }
};
ISLETS.forEach((s, n) => lives.forEach((life, k) => {
  const { buf } = drawIslet(s, life);
  const cx = (n % 3) * cw * lives.length + k * cw + cw / 2;
  const base = Math.floor(n / 3) * ch + ch - 12;
  const sink = Math.round((1 - life) * 8);
  blit(buf, Math.round(cx - buf.w / 2), base - buf.h + sink, TIERS[s.tier].haze);
  if (life < 1) { const bk = drawBank(Math.round(buf.w * (1.15 - life * 0.4)), s.seed); blit(bk, Math.round(cx - bk.w / 2), base - 24 + Math.round(life * 12), TIERS[s.tier].haze); }
}));
fs.writeFileSync(out, PNG.sync.write(p));
