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

// ── Tape ─────────────────────────────────────────────────────────────────────
/** Lime washi tape on a 2:1 diagonal, torn at both ends, faint diagonal weave. 26x14. */
let tape: Buf | null = null;
export function drawTape(): Buf {
  if (tape) return tape;
  const b = new Buf(26, 14);
  const L = 24;
  for (let x = 0; x < L; x++) {
    const y0 = Math.round(7.4 - x * 0.45);
    for (let k = 0; k < 6; k++) {
      const y = y0 + k;
      if ((x === 0 || x === L - 1) && (y + x) % 2 === 0) continue;
      if ((x === 1 || x === L - 2) && (y + x) % 4 === 1) continue;
      const weave = (x + k * 2) % 5 === 0;
      b.set(1 + x, 1 + y, k === 0 ? C.WHITE : k === 5 ? C.LIMED : weave ? C.LIME : C.LIMEL);
    }
  }
  outline(b);
  tape = b;
  return b;
}

// ── Binder clip ──────────────────────────────────────────────────────────────
/** A cobalt binder clip with folded wire handles. 18x11; rows 8-10 grip the page. */
let clip: Buf | null = null;
export function drawClip(): Buf {
  if (clip) return clip;
  const b = new Buf(18, 11);
  b.pattern(
    [
      '....WWWWWWWW....',
      '...W........R...',
      '...W........R...',
      '...Wkbbbbbbbk...',
      '...kbccccccCCk..',
      '..kbccccccccCCk.',
      '.kbcccccccccCCCk',
      'kbccccccccccCCCk',
      'kDDDDDDDDDDDDDDk',
    ],
    1,
    1,
    { W: C.WHITE, R: C.PAPER3, k: C.INK, b: C.COBL, c: C.COB, C: C.COBD, D: C.COBDD }
  );
  outline(b);
  clip = b;
  return b;
}

// ── Screw ────────────────────────────────────────────────────────────────────
/** A domed screw head, lit from the upper left, slot at 45°. 9x9. */
let screw: Buf | null = null;
export function drawScrew(): Buf {
  if (screw) return screw;
  const b = new Buf(9, 9);
  b.pattern(['.WPP.', 'WPPPQ', 'PPPQR', 'PPQQR', '.QRR.'], 2, 2, { W: C.WHITE, P: C.PAPER, Q: C.PAPER2, R: C.PAPER3 });
  b.set(3, 5, C.INK);
  b.set(4, 4, C.INK);
  b.set(5, 3, C.INK);
  outline(b);
  screw = b;
  return b;
}

// ── Speech tail ──────────────────────────────────────────────────────────────
/** The tail of a speech bubble, pointing left. Its right column is paper so it
 *  covers the bubble's border where they meet. 7x5. */
let tail: Buf | null = null;
export function drawTail(): Buf {
  if (tail) return tail;
  const b = new Buf(7, 5);
  b.pattern(['....kkk', '..kkPPP', 'kkPPPPP', '..kkPPP', '....kkk'], 0, 0, { k: C.INK, P: C.PAPER });
  tail = b;
  return b;
}

// ── Awning ───────────────────────────────────────────────────────────────────
/** A shop awning `w` pixels wide: cobalt and paper stripes, each lit on its left,
 *  ending in a rounded scallop. 14 tall. */
const awnings = new Map<number, Buf>();
export const AWNING_H = 14;
export function drawAwning(w: number): Buf {
  const hit = awnings.get(w);
  if (hit) return hit;
  const b = new Buf(w, AWNING_H);
  const SW = 8;
  const n = Math.max(1, Math.round((w - 2) / SW));
  const sw = (w - 2) / n;
  for (let x = 1; x < w - 1; x++) {
    const s = Math.min(n - 1, Math.floor((x - 1) / sw));
    const i = (x - 1 - s * sw) / sw; // 0..1 across the stripe
    const cob = s % 2 === 0;
    const ramp = cob ? [C.COBL, C.COB, C.COBD] : [C.WHITE, C.PAPER, C.PAPER2];
    const tone = (y: number) => (y <= 2 ? ramp[0] : i < 0.25 ? ramp[0] : i > 0.75 ? ramp[2] : ramp[1]);
    for (let y = 1; y <= 8; y++) b.set(x, y, tone(y));
    // a dark band where the front valance folds
    b.set(x, 9, ramp[2]);
    const d = Math.abs(i - 0.5);
    if (d < 0.42) b.set(x, 10, tone(10));
    if (d < 0.32) b.set(x, 11, ramp[2]);
  }
  outline(b);
  for (let x = 0; x < w; x++) b.set(x, 0, C.INK);
  awnings.set(w, b);
  return b;
}

// ── Bunting ──────────────────────────────────────────────────────────────────
/** Party flags on a sagging string, `w` pixels wide. */
const buntings = new Map<number, Buf>();
export function drawBunting(w: number): Buf {
  const hit = buntings.get(w);
  if (hit) return hit;
  const H = 20;
  const b = new Buf(w, H);
  const sag = Math.min(5, w / 40);
  const yAt = (x: number) => Math.round(1 + sag * (1 - ((x - w / 2) / (w / 2)) ** 2));
  const colors = [[C.LIMEL, C.LIME], [C.COBL, C.COB], [C.WHITE, C.PAPER], [C.LIMEL, C.LIME], [C.COBL, C.COB], [C.ROSE, C.ROSE]];
  const FW = 11;
  const n = Math.floor((w - 6) / (FW + 4));
  const gap = (w - n * FW) / (n + 1);
  for (let f = 0; f < n; f++) {
    const x0 = Math.round(gap + f * (FW + gap));
    const [lit, base] = colors[f % colors.length];
    for (let r = 0; r < 10; r++) {
      const inset = Math.floor(r / 2);
      for (let x = x0 + inset; x < x0 + FW - inset; x++) {
        const y = Math.max(yAt(x), yAt(x0), yAt(x0 + FW - 1)) + 1 + r;
        b.set(x, y, r === 0 || x < x0 + FW / 2 - 1 ? lit : base);
      }
    }
  }
  outline(b);
  for (let x = 0; x < w; x++) b.set(x, yAt(x), C.INK);
  buntings.set(w, b);
  return b;
}

// ── Pushpin ──────────────────────────────────────────────────────────────────
export type PinTone = 'lime' | 'cobalt' | 'rose';
const PIN_RAMP: Record<PinTone, number[]> = {
  lime: [C.WHITE, C.LIMEL, C.LIME, C.LIMED],
  cobalt: [C.WHITE, C.COBL, C.COB, C.COBD],
  rose: [C.WHITE, C.PAPER, C.ROSE, C.ROSE],
};
const pins = new Map<PinTone, Buf>();
/** A round pushpin head with its short needle shadow. 11x11. */
export function drawPin(tone: PinTone = 'lime'): Buf {
  const hit = pins.get(tone);
  if (hit) return hit;
  const r = PIN_RAMP[tone];
  const b = new Buf(11, 11);
  // the needle's shadow, down and to the right
  b.set(7, 8, C.INK);
  b.set(8, 9, C.INK);
  for (let y = 0; y < 11; y++)
    for (let x = 0; x < 11; x++) {
      const nx = (x + 0.5 - 5) / 3.6;
      const ny = (y + 0.5 - 4.6) / 3.6;
      const d = Math.hypot(nx, ny);
      if (d > 1) continue;
      const l = -0.6 * nx - 0.7 * ny + 0.4 * Math.sqrt(1 - d * d);
      b.set(x, y, l > 0.75 ? r[0] : l > 0.25 ? r[1] : l > -0.3 ? r[2] : r[3]);
    }
  outline(b);
  pins.set(tone, b);
  return b;
}
