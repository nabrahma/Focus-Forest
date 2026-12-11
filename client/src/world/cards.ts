/**
 * Day cards — every day you focus becomes a collectible poster card, drawn
 * pixel by pixel on a canvas: a header with the tree's name,
 * a lime band with the day's equation, the day's island chunk on blueprint
 * grid, and a "loading" bar for how far the tree grew. The same canvas is
 * shown in the app and exported for sharing, so they never drift apart.
 */
import { C, PAL_DAY, drawCloud } from './art';
import { buildDiorama, composeScene } from './world';
import { bufToCanvas } from './canvas';
import { drawStamp, STAMP_SIZE } from './decor';
import type { NavIconName } from './icons';

export interface CardDay {
  date: string;
  stage: number;
  glowLevel: number;
  totalSessions: number;
  sessionsWithTask: number;
  isBare?: boolean;
  stageProgress?: number;
  species?: string | null;
}

export const RARITIES = [
  { name: 'Common', tier: 1 },
  { name: 'Uncommon', tier: 2 },
  { name: 'Rare', tier: 3 },
  { name: 'Epic', tier: 4 },
  { name: 'Legendary', tier: 5 },
] as const;
export type Rarity = (typeof RARITIES)[number];

export function rarityOf(d: { stage: number; glowLevel: number }): Rarity {
  if (d.stage >= 4 && d.glowLevel >= 4) return RARITIES[4];
  if (d.stage >= 4 && d.glowLevel >= 3) return RARITIES[3];
  if (d.stage >= 4) return RARITIES[2];
  if (d.stage >= 3) return RARITIES[1];
  return RARITIES[0];
}

/** Big word and small word — e.g. "Full" / "tree". */
export function cardTitle(p: { stage: number; glow: number; withered?: boolean }) {
  let t: { big: string; small: string };
  if (p.withered) t = { big: 'Wilted', small: 'tree' };
  else if (p.stage <= 0) t = { big: 'Seed', small: 'planted' };
  else if (p.stage === 1) t = { big: 'Sprout', small: '' };
  else if (p.glow >= 4 && p.stage >= 3) t = { big: 'Moon', small: 'blossom' };
  else if (p.glow >= 3) t = { big: 'Bloom', small: p.stage >= 4 ? 'tree' : 'sapling' };
  else if (p.stage === 2) t = { big: 'Sapling', small: '' };
  else if (p.stage === 3) t = { big: 'Young', small: 'tree' };
  else t = { big: 'Full', small: 'tree' };
  return { ...t, full: t.small ? `${t.big} ${t.small}` : t.big };
}

/** A past day with no focus is a wilted tree; today with none is still a seed. */
export function cardTitleForDay(d: CardDay, today = false) {
  return cardTitle({ stage: d.stage, glow: d.glowLevel, withered: !today && (!!d.isBare || d.totalSessions === 0) });
}

/** The header stamp: what the day became. */
function stampIcon(d: CardDay, today = false): NavIconName {
  if (!today && (d.isBare || d.totalSessions === 0)) return 'wilt';
  if (d.glowLevel >= 3) return 'star';
  return d.stage >= 3 ? 'forest' : 'sprout';
}

export function cardNumber(n: number) {
  return `#${String(Math.max(1, n)).padStart(4, '0')}`;
}

// ── Canvas drawing ───────────────────────────────────────────────────────────
export const CARD_W = 192;
export const CARD_H = 266;
const FONT = '"DotGothic16"';

function hex(c: number) {
  return PAL_DAY[c];
}

let scratch: HTMLCanvasElement | null = null;

/**
 * Pixel text: rendered at the font's native 16px, thresholded to one palette
 * colour, then stamped at `scale` — so letters are hard pixels like the art.
 * Returns the width drawn (in card pixels).
 */
function text(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, color: number, scale = 1, align: 'left' | 'right' = 'left') {
  scratch ??= document.createElement('canvas');
  const sc = scratch;
  const m = sc.getContext('2d', { willReadFrequently: true })!;
  m.font = `16px ${FONT}`;
  const w = Math.ceil(m.measureText(s).width) + 2;
  sc.width = w;
  sc.height = 20;
  const g = sc.getContext('2d', { willReadFrequently: true })!;
  g.font = `16px ${FONT}`;
  g.textBaseline = 'top';
  g.fillStyle = '#000';
  g.fillText(s, 0, 1);
  const data = g.getImageData(0, 0, w, 20).data;
  const left = align === 'right' ? x - w * scale : x;
  ctx.fillStyle = hex(color);
  for (let j = 0; j < 20; j++)
    for (let i = 0; i < w; i++) if (data[(j * w + i) * 4 + 3] > 110) ctx.fillRect(left + i * scale, y + j * scale, scale, scale);
  return w * scale;
}

function measure(s: string) {
  scratch ??= document.createElement('canvas');
  const m = scratch.getContext('2d')!;
  m.font = `16px ${FONT}`;
  return Math.ceil(m.measureText(s).width) + 2;
}

export async function fontsReady(sample = 'Aa') {
  try {
    await document.fonts.load(`16px ${FONT}`, sample);
  } catch {
    /* fall back to whatever is available */
  }
}

/** Pixel sun, like the poster's. */
function sun(ctx: CanvasRenderingContext2D, x: number, y: number, color: number) {
  const rows = ['....a....', '.a..a..a.', '..a...a..', '....a....', 'aa.aaa.aa', '...aaa...', '..a...a..', '.a..a..a.', '....a....'];
  rows[3] = '...aaa...';
  ctx.fillStyle = hex(color);
  rows.forEach((r, j) => [...r].forEach((ch, i) => ch === 'a' && ctx.fillRect(x + i * 2, y + j * 2, 2, 2)));
}

/** Checker block, like the poster's. */
function checker(ctx: CanvasRenderingContext2D, x: number, y: number, color: number) {
  ctx.fillStyle = hex(color);
  for (let j = 0; j < 4; j++) for (let i = 0; i < 6; i++) if ((i + j) % 2 === 0) ctx.fillRect(x + i * 3, y + j * 3, 3, 3);
}

export interface CardInput {
  day: CardDay;
  n: number;
  minutes?: number;
  seed: string;
  today?: boolean;
}

/** Draw a card at native size (CARD_W × CARD_H). */
export async function renderCard({ day, n, minutes, seed, today }: CardInput): Promise<HTMLCanvasElement> {
  const t = cardTitleForDay(day, today);
  await fontsReady(`${t.full}0123456789%#=+·`);
  const cv = document.createElement('canvas');
  cv.width = CARD_W;
  cv.height = CARD_H;
  const ctx = cv.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  const W = CARD_W;
  const H = CARD_H;
  const fill = (x: number, y: number, w: number, h: number, c: number) => {
    ctx.fillStyle = hex(c);
    ctx.fillRect(x, y, w, h);
  };

  // frame
  fill(0, 0, W, H, C.INK);
  fill(2, 2, W - 4, H - 4, C.PAPER);

  // ── header: big name
  const bigScale = measure(t.big) * 2 <= W - 16 - STAMP_SIZE ? 2 : 1;
  text(ctx, t.big, 9, 6, C.INK, bigScale);
  const stamp = drawStamp(stampIcon(day, today), day.glowLevel >= 3 ? 'lime' : 'paper');
  ctx.drawImage(bufToCanvas(stamp), W - 7 - stamp.w, 5);
  const rarity = rarityOf(day);
  const sub = `${t.small ? t.small + ' ' : ''}${cardNumber(n)}`;
  text(ctx, sub, 9, 40, C.INK);
  // rarity pips, right side of line 2
  for (let k = 0; k < 5; k++) {
    const x = W - 10 - (5 - k) * 8;
    fill(x, 45, 6, 6, C.INK);
    fill(x + 1, 46, 4, 4, k < rarity.tier ? C.LIME : C.PAPER);
  }
  fill(2, 60, W - 4, 2, C.INK);

  // ── lime band: the day as an equation
  fill(2, 62, W - 4, 38, C.LIME);
  checker(ctx, 8, 68, C.COB);
  const sessions = day.totalSessions;
  const tasks = day.sessionsWithTask;
  const line1 = sessions ? `${sessions} session${sessions === 1 ? '' : 's'} +` : today ? 'start a' : 'no focus';
  const line2 = sessions ? `${tasks} task${tasks === 1 ? '' : 's'} = ${minutes !== undefined ? `${minutes}m` : 'grown'}` : today ? 'session = 1 tree' : 'this day';
  text(ctx, line1, 30, 63, C.COB);
  text(ctx, line2, 30, 80, C.COB);
  sun(ctx, W - 28, 71, C.COB);
  fill(2, 100, W - 4, 2, C.INK);

  // ── scene: blueprint grid, a cloud, the island chunk
  const sy = 102;
  const sh = 126;
  fill(2, sy, W - 4, sh, C.SKY);
  ctx.fillStyle = hex(C.GRID);
  for (let x = 2 + 11; x < W - 2; x += 12) ctx.fillRect(x, sy, 1, sh);
  for (let y = sy + 9; y < sy + sh; y += 12) ctx.fillRect(2, y, W - 4, 1);
  const cloud = bufToCanvas(drawCloud((n % 5) + 1));
  ctx.drawImage(cloud, W - cloud.width - 8, sy + 8);
  const scene = composeScene(
    buildDiorama(
      { date: day.date, stage: day.stage, glow: day.glowLevel, sessions: day.totalSessions, bare: !!day.isBare, species: day.species, growth: day.stageProgress },
      seed,
      today
    )
  );
  const art = bufToCanvas(scene.buf);
  ctx.drawImage(art, Math.round((W - art.width) / 2) + 6, sy + sh - art.height - 4);
  // rarity widget, like the poster's "vibes 100%"
  fill(8, sy + 8, 62, 30, C.INK);
  fill(9, sy + 9, 60, 28, C.COBD);
  text(ctx, rarity.name.length > 7 ? rarity.name.slice(0, 6) + '.' : rarity.name, 12, sy + 9, C.LIMEL);
  for (let k = 0; k < 5; k++) {
    fill(12 + k * 11, sy + 27, 9, 6, C.LIMEL);
    if (k >= rarity.tier) fill(13 + k * 11, sy + 28, 7, 4, C.COBD);
  }
  fill(2, sy + sh, W - 4, 2, C.INK);

  // ── bottom bar: growth "loading"
  const by = sy + sh + 2;
  fill(2, by, W - 4, H - 2 - by, C.LIME);
  const pct = Math.round(Math.min(1, (day.stageProgress ?? day.stage) / 4) * 100);
  const label = !today && (day.isBare || day.totalSessions === 0) ? 'wilted' : 'growth';
  const lw = text(ctx, label, 7, by + 9, C.INK);
  const pctW = measure(`${pct}%`);
  const bx = 7 + lw + 6;
  const bw = W - 8 - pctW - 6 - bx;
  fill(bx, by + 12, bw, 12, C.INK);
  fill(bx + 1, by + 13, bw - 2, 10, C.PAPER);
  const segs = 8;
  const segW = Math.floor((bw - 4) / segs);
  for (let k = 0; k < Math.round((pct / 100) * segs); k++) fill(bx + 2 + k * segW, by + 14, segW - 1, 8, C.COB);
  text(ctx, `${pct}%`, W - 7, by + 9, C.COB, 1, 'right');

  return cv;
}

/** Share or download a card as a crisp PNG. */
export async function shareCard(input: CardInput, owner?: string): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const card = await renderCard(input);
  const scale = 4;
  const pad = 12;
  const out = document.createElement('canvas');
  out.width = (CARD_W + pad * 2) * scale;
  out.height = (CARD_H + pad * 2 + (owner ? 14 : 0)) * scale;
  const ctx = out.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = PAL_DAY[C.PAPER2];
  ctx.fillRect(0, 0, out.width, out.height);
  // hard drop shadow
  ctx.fillStyle = PAL_DAY[C.INK];
  ctx.fillRect((pad + 4) * scale, (pad + 4) * scale, CARD_W * scale, CARD_H * scale);
  ctx.drawImage(card, pad * scale, pad * scale, CARD_W * scale, CARD_H * scale);
  if (owner) {
    const foot = document.createElement('canvas');
    foot.width = CARD_W + pad * 2;
    foot.height = 16;
    const f = foot.getContext('2d')!;
    text(f, `${owner} · focusforest`, 0, 0, C.INK);
    ctx.drawImage(foot, pad * scale, (pad + CARD_H + 6) * scale, foot.width * scale, foot.height * scale);
  }
  const blob: Blob | null = await new Promise(res => out.toBlob(res, 'image/png'));
  if (!blob) return 'cancelled';
  const file = new File([blob], `focusforest-${input.day.date}.png`, { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'My FocusForest card' });
      return 'shared';
    } catch {
      return 'cancelled';
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return 'downloaded';
}
