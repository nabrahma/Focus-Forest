/**
 * UI decor drawn like the world: palette pixels, a 1px ink outline, light from
 * the upper left.
 *
 * - drawStamp: a perforated postage stamp holding an icon. Panels and popups
 *   wear one in the corner as a title badge.
 * - drawCoil: one turn of a notebook's spiral wire, rising out of a punched hole
 *   over the top edge of the page. Repeated along a panel, it becomes a booklet.
 */
import { Buf, C, outline } from './art.ts';
import { drawNavIcon, type NavIconName } from './icons.ts';

export type StampTone = 'paper' | 'lime' | 'cobalt';

const TONES: Record<StampTone, { fill: number; lit: number; rule: number }> = {
  paper: { fill: C.PAPER, lit: C.WHITE, rule: C.COB },
  lime: { fill: C.LIME, lit: C.LIMEL, rule: C.INK },
  cobalt: { fill: C.COB, lit: C.COBL, rule: C.PAPER },
};

/** 28x28: a 26px stamp with perforated edges, inner rule, icon in the middle. */
export const STAMP_SIZE = 28;

const stamps = new Map<string, Buf>();

export function drawStamp(icon: NavIconName, tone: StampTone = 'paper'): Buf {
  const key = `${icon}:${tone}`;
  const hit = stamps.get(key);
  if (hit) return hit;
  const t = TONES[tone];
  const b = new Buf(STAMP_SIZE, STAMP_SIZE);
  const lo = 1;
  const hi = STAMP_SIZE - 2;
  // body, lit on the top and left edges
  b.rect(lo, lo, hi - lo + 1, hi - lo + 1, t.fill);
  for (let k = lo; k <= hi; k++) {
    b.set(k, lo, t.lit);
    b.set(lo, k, t.lit);
  }
  // perforation: bite a notch every 3 pixels along each edge, corners kept
  for (let k = lo + 2; k <= hi - 2; k += 3) {
    b.set(k, lo, 0);
    b.set(k, hi, 0);
    b.set(lo, k, 0);
    b.set(hi, k, 0);
  }
  // inner rule, 3px in
  const r0 = lo + 3;
  const r1 = hi - 3;
  for (let k = r0; k <= r1; k++) {
    if (k % 2 === 0) continue;
    b.set(k, r0, t.rule);
    b.set(k, r1, t.rule);
    b.set(r0, k, t.rule);
    b.set(r1, k, t.rule);
  }
  // the icon carries its own outline
  const ic = drawNavIcon(icon);
  b.blit(ic, ((STAMP_SIZE - ic.w) >> 1), ((STAMP_SIZE - ic.h) >> 1));
  outline(b);
  stamps.set(key, b);
  return b;
}

/**
 * One coil, 10x13: a wire loop over the page's top edge. The front leg (lit)
 * comes down over the page into a punched hole; the back leg (shaded) drops
 * behind the edge. Row COIL_EDGE sits on the page's top border.
 */
export const COIL_W = 10;
export const COIL_H = 13;
export const COIL_EDGE = 7;

let coil: Buf | null = null;

export function drawCoil(): Buf {
  if (coil) return coil;
  const b = new Buf(COIL_W, COIL_H);
  b.pattern(
    [
      '...kkkk...',
      '..kWPPRk..',
      '.kWPkkQRk.',
      '.kWk..kRk.',
      '.kWk..kRk.',
      '.kPk..kRk.',
      '.kPk..kRk.',
      '.kPk..kkk.',
      '.kPk......',
      '.kPQk.....',
      'kkkkkk....',
      'kkkkkk....',
      '.RRRR.....',
    ],
    0,
    0,
    { k: C.INK, W: C.WHITE, P: C.PAPER, Q: C.PAPER2, R: C.PAPER3 }
  );
  coil = b;
  return b;
}
