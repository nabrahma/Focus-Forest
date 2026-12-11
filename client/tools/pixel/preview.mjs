/**
 * Renders the world art to PNGs for eyeballing, with no browser:
 *   node tools/pixel/preview.mjs <outDir> [days] [--night]
 */
import fs from 'node:fs';
import path from 'node:path';
import { PNG } from 'pngjs';
import * as A from '../../src/world/art.ts';
import * as W from '../../src/world/world.ts';
import * as LM from '../../src/world/landmarks.ts';

const out = process.argv[2] || '.';
const nDays = Number(process.argv[3] || 40);
const PAL = (process.argv.includes('--night') ? A.PAL_NIGHT : A.PAL_DAY).map(h => [1, 3, 5, 7].map(i => parseInt(h.slice(i, i + 2) || 'ff', 16)));

function png(buf, scale, bg = A.C.SKY) {
  const p = new PNG({ width: buf.w * scale, height: buf.h * scale });
  for (let y = 0; y < p.height; y++)
    for (let x = 0; x < p.width; x++) {
      let c = buf.px[Math.floor(y / scale) * buf.w + Math.floor(x / scale)];
      if (!c) c = bg;
      const [r, g, b] = PAL[c];
      const i = (y * p.width + x) * 4;
      p.data[i] = r; p.data[i + 1] = g; p.data[i + 2] = b; p.data[i + 3] = 255;
    }
  return PNG.sync.write(p);
}

function spriteFor(d) {
  if (d.kind === 'tree') {
    const p = d.plot;
    return A.drawTree({ species: p.species, stage: p.stage, glow: p.glow, withered: p.withered, seed: p.seed });
  }
  const pr = d.prop;
  switch (pr.kind) {
    case 'cabin': return LM.drawCabin();
    case 'lantern': return LM.drawLantern();
    case 'gate': return LM.drawGate();
    case 'bench': return LM.drawBench();
    case 'sign': return LM.drawSign();
    case 'rock': return A.drawRock(pr.seed);
    case 'flowers': return A.drawFlowers(pr.seed);
    case 'tuft': return A.drawTuft(pr.seed);
    case 'mushroom': return A.drawMushroom();
    case 'bush': return A.drawBush(pr.seed);
  }
}

// fake history
const days = [];
const today = '2026-12-11';
const t0 = new Date(2026, 11, 11);
for (let k = nDays - 1; k >= 1; k--) {
  const d = new Date(t0); d.setDate(d.getDate() - k);
  const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const r = A.hash2(k, 3, 9);
  const bare = r < 0.12;
  days.push({ date, stage: bare ? 0 : 1 + Math.floor(A.hash2(k, 4, 9) * 4), glow: Math.floor(A.hash2(k, 5, 9) * 5), sessions: bare ? 0 : 3, bare });
}
days.push({ date: today, stage: 2, glow: 0, sessions: 2, bare: false });
const world = W.buildWorld(days, today, { grownDays: nDays, bestStreak: 9 }, 'demo-user');
const g = W.paintGround(world);
const b = world.bounds;
const scene = new A.Buf(b.x1 - b.x0 + 40, b.y1 - b.y0 + 40);
const ox = -b.x0 + 20, oy = -b.y0 + 20;
// clouds behind
scene.blit(A.drawCloud(1, true), 10, 20);
scene.blit(A.drawCloud(2), scene.w - 60, 40);
scene.blit(g.buf, g.ox + ox, g.oy + oy);
for (const d of W.drawables(world)) {
  const s = spriteFor(d);
  scene.blit(s, d.x + ox - s.ax, d.y + oy - s.ay);
}
fs.writeFileSync(path.join(out, 'world.png'), png(scene, 3));

// sprite sheet: species × stage, plus glow variants
const sheet = new A.Buf(A.TREE_W * 7, A.TREE_H * 7);
A.SPECIES.forEach((sp, r) => {
  for (let st = 0; st <= 4; st++) sheet.blit(A.drawTree({ species: sp, stage: st, seed: 3 }), st * A.TREE_W, r * A.TREE_H);
  sheet.blit(A.drawTree({ species: sp, stage: 4, glow: 3, seed: 3 }), 5 * A.TREE_W, r * A.TREE_H);
  sheet.blit(A.drawTree({ species: sp, stage: 4, glow: 4, seed: 3 }), 6 * A.TREE_W, r * A.TREE_H);
});
for (let st = 1; st <= 4; st++) sheet.blit(A.drawTree({ species: 'oak', stage: st, withered: true, seed: 3 }), (st - 1) * A.TREE_W, 5 * A.TREE_H);
const props = [LM.drawCabin(), LM.drawLantern(), LM.drawGate(), LM.drawBench(), LM.drawSign(), A.drawRock(1), A.drawFlowers(2), A.drawMushroom(), A.drawBush(4), A.drawMarker()];
let x = 0;
for (const p of props) { sheet.blit(p, x, 6 * A.TREE_H); x += p.w + 2; }
fs.writeFileSync(path.join(out, 'sheet.png'), png(sheet, 4, A.C.PAPER));
console.log('ok', world.plots.length, 'plots', world.tiles.size, 'tiles');

// Mio
{
  const poses = ['idle', 'walk', 'water', 'cheer', 'sit', 'wave'];
  const row = new A.Buf(poses.length * 2 * 20, 28);
  poses.forEach((p, i) => [0, 1].forEach(f => row.blit(A.drawMio(p, f), (i * 2 + f) * 20 + 1, 2)));
  fs.writeFileSync(path.join(out, 'mio.png'), png(row, 8, A.C.PAPER));
  const faces = ['smile', 'joy', 'calm', 'sad', 'surprised', 'determined'];
  const sheet = new A.Buf(faces.length * 60, 60);
  faces.forEach((f, i) => sheet.blit(A.drawMioPortrait(f), i * 60 + 2, 2));
  fs.writeFileSync(path.join(out, 'mio-faces.png'), png(sheet, 5, A.C.PAPER));
  // growth strip: oak and pine through 0..4
  const steps = 17;
  const g = new A.Buf(steps * 30, A.TREE_H * 2);
  ['oak', 'pine'].forEach((sp, r) => { for (let k = 0; k < steps; k++) g.blit(A.drawTree({ species: sp, stage: 0, growth: (k / (steps - 1)) * 4, seed: 3 }), k * 30 - 9, r * A.TREE_H); });
  fs.writeFileSync(path.join(out, 'growth.png'), png(g, 3, A.C.PAPER));
}
