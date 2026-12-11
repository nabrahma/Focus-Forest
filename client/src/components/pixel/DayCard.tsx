import { cx } from '../ui';
import PixelTree, { SPRITE, spriteFor } from './PixelTree';
import PixelIcon from './PixelIcon';
import { shortDate } from '../../lib/forest';

/**
 * Collectible day card — every grown day becomes a card, like a trading card:
 * the day's tree on a dithered screen, a name, a rarity and the day's numbers.
 */

export interface CardDay {
  date: string;
  stage: number;
  glowLevel: number;
  totalSessions: number;
  sessionsWithTask: number;
  isBare?: boolean;
}

export const RARITIES = [
  { name: 'Common', stars: 1, color: '#93A6A1' },
  { name: 'Uncommon', stars: 2, color: '#1EBC73' },
  { name: 'Rare', stars: 3, color: '#0EAF9B' },
  { name: 'Epic', stars: 4, color: '#F79617' },
  { name: 'Legendary', stars: 5, color: '#C32454' },
] as const;

/** Rarity from how the day went: growth stage, then the golden glow. */
export function rarityOf(d: CardDay) {
  if (d.stage >= 4 && d.glowLevel >= 4) return RARITIES[4];
  if (d.stage >= 4 && d.glowLevel >= 3) return RARITIES[3];
  if (d.stage >= 4) return RARITIES[2];
  if (d.stage >= 3) return RARITIES[1];
  return RARITIES[0];
}

const NAMES = ['Bare Soil', 'Sprout', 'Sapling', 'Young Tree', 'Full Tree'];
export function cardName(d: CardDay) {
  if (d.isBare || d.totalSessions === 0) return 'Bare Soil';
  const base = NAMES[Math.max(0, Math.min(4, d.stage))];
  return d.glowLevel >= 3 && d.stage >= 1 ? `Golden ${base}` : base;
}

export function cardNumber(n: number) {
  return `#${String(Math.max(1, n)).padStart(4, '0')}`;
}

interface Props {
  day: CardDay;
  /** Day index since the user started (card number). */
  number: number;
  minutes?: number;
  /** Sprite scale; the card sizes around it. */
  scale?: 2 | 3 | 4;
  className?: string;
  tilt?: boolean;
}

export default function DayCard({ day, number, minutes, scale = 3, className, tilt }: Props) {
  const rarity = rarityOf(day);
  const bare = day.isBare || day.totalSessions === 0;
  const art = SPRITE * scale;
  return (
    <div
      className={cx('ff-mint relative select-none p-3 transition-transform duration-300', tilt && 'hover:-translate-y-1', className)}
      style={{ width: art + 30 }}
    >
      {/* Header: stripes + day number + rarity gem */}
      <div className="flex items-center gap-2 h-5 mb-2">
        <span className="ff-stripes text-night-900 h-3 w-12 rounded-[2px]" aria-hidden />
        <span className="font-mono text-[10px] font-bold tracking-[0.14em]">DAY {cardNumber(number).slice(1)}</span>
        <span className="ml-auto w-3.5 h-3.5 rotate-45 border-2 border-night-900" style={{ background: rarity.color }} title={rarity.name} />
      </div>

      {/* Art screen */}
      <div className="ff-screen flex items-end justify-center" style={{ height: art + 6 }}>
        <PixelTree stage={bare ? 0 : day.stage} glow={day.glowLevel} scale={scale} withered={false} animated={false} />
      </div>

      {/* Footer */}
      <div className="flex items-center justify-between mt-2.5 font-mono text-[10px] font-bold tracking-[0.12em]">
        <span>{shortDate(day.date).toUpperCase()} · {cardNumber(number)}</span>
        <span>{rarity.stars}/5</span>
      </div>
      <div className={cx('font-pixel font-bold leading-none mt-1.5 truncate', cardName(day).length > 12 && scale < 4 ? 'text-[19px]' : 'text-[24px]')}>{cardName(day)}</div>
      <div className="flex items-center gap-2.5 mt-2.5">
        <span className="inline-flex items-center gap-1 font-mono text-[11px] font-bold">
          <PixelIcon name="timer" scale={1} /> {minutes !== undefined ? `${minutes}m` : `${day.totalSessions}×`}
        </span>
        <span className="inline-flex items-center gap-1 font-mono text-[11px] font-bold">
          <PixelIcon name="check" scale={1} /> {day.sessionsWithTask}/{day.totalSessions}
        </span>
        <span className="ml-auto flex gap-[3px]" aria-label={`${rarity.name}, ${rarity.stars} of 5`}>
          {Array.from({ length: 5 }, (_, i) => (
            <span key={i} className="w-2 h-2 border-[1.5px] border-night-900" style={{ background: i < rarity.stars ? '#0A0C0D' : 'transparent' }} />
          ))}
        </span>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Share as an image — drawn on a canvas so it works offline and needs no
// screenshot library. 3× resolution, nearest-neighbour sprite.
// ─────────────────────────────────────────────────────────────────────────────
const INK = '#0A0C0D';
const MINT = '#30E1B9';
const MINT_SOFT = '#8FF8E2';
const MINT_DARK = '#0B5E65';

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export async function renderCardPNG(day: CardDay, number: number, minutes?: number, owner?: string): Promise<Blob> {
  await Promise.all([document.fonts.load('700 28px "Pixelify Sans"'), document.fonts.load('700 10px "Space Mono"')]).catch(() => undefined);
  const S = 3; // output scale
  const W = 300;
  const H = 396;
  const canvas = document.createElement('canvas');
  canvas.width = W * S;
  canvas.height = H * S;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(S, S);
  ctx.imageSmoothingEnabled = false;

  // Backdrop
  ctx.fillStyle = '#0E1113';
  ctx.fillRect(0, 0, W, H);

  // Card body with hard drop shadow
  const cx0 = 22;
  const cy0 = 22;
  const cw = W - 44;
  const ch = H - 58;
  ctx.fillStyle = MINT_DARK;
  roundRect(ctx, cx0, cy0 + 6, cw, ch, 10);
  ctx.fill();
  ctx.fillStyle = MINT;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  roundRect(ctx, cx0, cy0, cw, ch, 10);
  ctx.fill();
  ctx.stroke();

  // Header stripes
  ctx.save();
  ctx.beginPath();
  ctx.rect(cx0 + 12, cy0 + 14, 46, 10);
  ctx.clip();
  ctx.fillStyle = INK;
  for (let i = -10; i < 60; i += 6) {
    ctx.beginPath();
    ctx.moveTo(cx0 + 12 + i, cy0 + 24);
    ctx.lineTo(cx0 + 12 + i + 6, cy0 + 14);
    ctx.lineTo(cx0 + 12 + i + 9, cy0 + 14);
    ctx.lineTo(cx0 + 12 + i + 3, cy0 + 24);
    ctx.fill();
  }
  ctx.restore();
  ctx.fillStyle = INK;
  ctx.font = '700 10px "Space Mono", monospace';
  ctx.textBaseline = 'middle';
  ctx.fillText(`DAY ${cardNumber(number).slice(1)}`, cx0 + 66, cy0 + 19.5);
  const rarity = rarityOf(day);
  ctx.save();
  ctx.translate(cx0 + cw - 20, cy0 + 19);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = rarity.color;
  ctx.fillRect(-5, -5, 10, 10);
  ctx.strokeRect(-5, -5, 10, 10);
  ctx.restore();

  // Screen with checker dither
  const sx = cx0 + 12;
  const sy = cy0 + 34;
  const sw = cw - 24;
  const sh = 212;
  ctx.fillStyle = MINT;
  ctx.fillRect(sx, sy, sw, sh);
  ctx.fillStyle = MINT_SOFT;
  for (let y = 0; y < sh; y += 2) for (let x = (y / 2) % 2 === 0 ? 0 : 2; x < sw; x += 4) ctx.fillRect(sx + x, sy + y, 1, 1);
  const sprite = await loadImage(spriteFor(day.isBare || day.totalSessions === 0 ? 0 : day.stage, day.glowLevel));
  const size = 192;
  ctx.drawImage(sprite, sx + (sw - size) / 2, sy + sh - size - 2, size, size);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.strokeRect(sx, sy, sw, sh);

  // Footer text
  ctx.fillStyle = INK;
  ctx.font = '700 10px "Space Mono", monospace';
  ctx.fillText(`${shortDate(day.date).toUpperCase()} · ${cardNumber(number)}`, sx, sy + sh + 16);
  ctx.textAlign = 'right';
  ctx.fillText(`${rarity.name.toUpperCase()} ${rarity.stars}/5`, sx + sw, sy + sh + 16);
  ctx.textAlign = 'left';
  ctx.font = '700 28px "Pixelify Sans", monospace';
  ctx.fillText(cardName(day), sx, sy + sh + 42);
  ctx.font = '700 11px "Space Mono", monospace';
  ctx.fillText(`${minutes !== undefined ? `${minutes} MIN` : `${day.totalSessions} SESSIONS`}  ·  ${day.sessionsWithTask}/${day.totalSessions} TASKS DONE`, sx, sy + sh + 68);

  // Brand line under the card
  ctx.fillStyle = '#93A6A1';
  ctx.font = '700 10px "Space Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText(`FOCUSFOREST${owner ? ` · ${owner.toUpperCase()}` : ''}`, W / 2, H - 16);

  return new Promise((resolve, reject) => canvas.toBlob(b => (b ? resolve(b) : reject(new Error('Canvas export failed'))), 'image/png'));
}

/** Share via the OS sheet where supported, else download the PNG. */
export async function shareCard(day: CardDay, number: number, minutes?: number, owner?: string) {
  const blob = await renderCardPNG(day, number, minutes, owner);
  const file = new File([blob], `focusforest-day-${day.date}.png`, { type: 'image/png' });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.canShare?.({ files: [file] })) {
    await nav.share({ files: [file], title: `${cardName(day)} — FocusForest` });
    return 'shared' as const;
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return 'downloaded' as const;
}
