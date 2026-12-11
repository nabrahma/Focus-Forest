/**
 * Menu icons: 16x16 full-colour sprites in the world's palette, drawn by the
 * same rules as the island (one light from the upper left, hard ramp steps,
 * white only at the hottest glint, a 1px ink outline). Each is a tiny scene
 * of the place it opens: the stopwatch, a patch of forest, the trophy, the
 * keeper, and the streak's flame.
 */
import { Buf, C, outline } from './art.ts';

export type NavIconName = 'timer' | 'forest' | 'ranks' | 'me' | 'flame' | 'flame-cold' | 'leaf' | 'hammer' | 'radio';
/** Art is drawn on 16x16; the sprite is 18x18 so the outline has room. */
export const NAV_ICON_SIZE = 18;

/** Light on a disc or sphere point: -1 lit (upper left) … 1 shade. */
const side = (nx: number, ny: number) => (nx + ny) / Math.SQRT2;

/** Fill an ellipse, colouring each pixel from its normalised position. */
function disc(b: Buf, cx: number, cy: number, rx: number, ry: number, paint: (nx: number, ny: number, d: number) => number) {
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
    for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const nx = (x + 0.5 - cx) / rx;
      const ny = (y + 0.5 - cy) / ry;
      const d = Math.hypot(nx, ny);
      if (d <= 1) {
        const c = paint(nx, ny, d);
        if (c) b.set(x, y, c);
      }
    }
}

/** A sphere in a ramp (dark → light), lit from the upper left. */
const sphere = (ramp: readonly number[]) => (nx: number, ny: number, d: number) => {
  const l = -0.62 * nx - 0.68 * ny + 0.45 * Math.sqrt(Math.max(0, 1 - d * d));
  const i = l > 0.62 ? 3 : l > 0.18 ? 2 : l > -0.28 ? 1 : 0;
  return ramp[Math.min(ramp.length - 1, i)];
};

function timer(b: Buf) {
  b.rect(6, 0, 4, 1, C.PAPER);
  b.rect(7, 1, 2, 1, C.PAPER3);
  b.set(13, 2, C.PAPER2);
  disc(b, 8, 9, 6.5, 6.5, (nx, ny, d) => {
    if (d > 0.8) {
      const l = side(nx, ny);
      return l < -0.55 ? C.WHITE : l < 0.2 ? C.PAPER : l < 0.7 ? C.PAPER2 : C.PAPER3;
    }
    if (d > 0.66) {
      const a = (Math.atan2(nx, -ny) / (2 * Math.PI) + 1) % 1;
      return a < 0.72 ? (side(nx, ny) < 0 ? C.LIMEL : C.LIME) : C.COBD;
    }
    return C.COBDD;
  });
  // hands: minute to 12, a lime second hand toward 2
  b.set(8, 6, C.PAPER);
  b.set(8, 7, C.PAPER);
  b.set(8, 8, C.WHITE);
  b.set(9, 8, C.LIMEL);
  b.set(10, 7, C.LIMEL);
}

function forest(b: Buf) {
  // a lime iso tile with a paper cliff
  for (let y = -3; y <= 3; y++)
    for (let x = -7; x <= 6; x++) {
      if (Math.abs(x + 0.5) / 7.2 + Math.abs(y) / 3.4 > 1) continue;
      b.set(8 + x, 11 + y, y > 0 && x >= 1 ? C.LIMED : y < 0 && x < -2 ? C.LIMEL : C.LIME);
    }
  for (let x = -6; x <= 5; x++) {
    const depth = x < -3 || x > 2 ? 1 : 2;
    for (let k = 1; k <= depth; k++) b.set(8 + x, 14 - Math.floor(Math.abs(x + 0.5) / 2.2) + k, x < 0 ? C.PAPER2 : C.PAPER3);
  }
  // a pine at the back right
  for (let y = 0; y < 8; y++) {
    const half = Math.floor(y / 2) + 1;
    for (let x = -half; x < half; x++) b.set(11 + x, 2 + y, x < 0 ? C.TEAL : C.PINE);
  }
  b.set(11, 10, C.COBDD);
  // a round tree at the front left, lit
  b.rect(5, 9, 1, 3, C.COBD);
  disc(b, 5.5, 6.5, 3.6, 3.4, sphere([C.TEAL, C.LIMED, C.LIME, C.LIMEL]));
  b.set(4, 5, C.WHITE);
}

function ranks(b: Buf) {
  // hand-placed: at 16px a pixel artist's cup beats any formula
  b.pattern(
    [
      '..wwppppppqq..',
      'qqwppppppppqrr',
      'q.wpLLLLLLpq.r',
      'q.wppplpppqq.r',
      '.qwpplllppqqr.',
      '..wppplppqqr..',
      '...wppppqqr...',
      '....wppqqr....',
      '.....wpqr.....',
      '.....wpqr.....',
      '....ccccdd....',
      '...cccccddd...',
      '...eeeeeeee...',
    ],
    1,
    1,
    { w: C.WHITE, p: C.PAPER, q: C.PAPER2, r: C.PAPER3, L: C.LIME, l: C.LIMEL, c: C.COB, d: C.COBD, e: C.COBDD }
  );
}

function me(b: Buf) {
  // the keeper: a cobalt hood and shoulders, a paper face, a lime scarf
  disc(b, 8, 13.5, 6.5, 3.5, (nx, ny) => (side(nx, ny) < -0.2 ? C.COB : C.COBD));
  disc(b, 8, 6.5, 5.5, 5.5, (nx, ny) => (side(nx, ny) < -0.35 ? C.COBL : side(nx, ny) < 0.35 ? C.COB : C.COBD));
  disc(b, 8, 7.5, 3.5, 3.4, (nx, ny) => (side(nx, ny) > 0.5 ? C.PAPER2 : C.PAPER));
  // fringe, eyes, blush-free and simple
  b.rect(5, 4, 6, 1, C.COBD);
  b.set(6, 5, C.COBD);
  b.set(9, 5, C.COBD);
  b.set(6, 7, C.INK);
  b.set(9, 7, C.INK);
  b.set(7, 9, C.PAPER3);
  b.set(8, 9, C.PAPER3);
  b.rect(4, 11, 8, 1, C.LIME);
  b.rect(4, 11, 3, 1, C.LIMEL);
  b.rect(9, 12, 2, 2, C.LIMED);
  b.set(5, 2, C.WHITE);
}

function flame(b: Buf, cold: boolean) {
  // three tongues licking up and to the right, hot white core at the base
  b.pattern(
    [
      '.......a......',
      '......ab......',
      '.....abb...a..',
      '....abbb..ab..',
      '..a.abcbb.abb.',
      '.ab.abccb.abb.',
      '.abbabccbbabb.',
      'abbbbcccbbbbbb',
      'abbbccddccbbbb',
      'abbccddddcbbbb',
      'abbcddddddcbb.',
      '.abccddddccbb.',
      '..abbccccbbb..',
      '....bbbbbb....',
    ],
    1,
    1,
    cold ? { a: C.PAPER, b: C.PAPER3, c: C.PAPER2, d: C.PAPER } : { a: C.LIMEL, b: C.LIMED, c: C.LIME, d: C.WHITE }
  );
}

/** The currency: a lime leaf with a white vein, lit from the upper left. */
function leaf(b: Buf) {
  b.pattern(
    [
      '.........aa..',
      '.......aabb..',
      '.....aabbbbc.',
      '....abbwbbbc.',
      '...abbwbbbcc.',
      '..abbwbbbcc..',
      '..abwbbbcc...',
      '.abwbbbcc....',
      '.awbbcc......',
      '.wbcc........',
      'w............',
      'w............',
    ],
    1,
    2,
    { a: C.LIMEL, b: C.LIME, c: C.LIMED, w: C.WHITE }
  );
}

/** Build mode: a mallet with a cobalt head on a paper handle. */
function hammer(b: Buf) {
  b.pattern(
    [
      '...aaaaab.....',
      '..aaaaaabb....',
      '..cccccbbb....',
      '...ccccbb.....',
      '......pq......',
      '.....pq.......',
      '....pq........',
      '...pq.........',
      '..pq..........',
      '.pq...........',
      'pq............',
    ],
    1,
    3,
    { a: C.COBL, b: C.COBD, c: C.COB, p: C.PAPER, q: C.PAPER3 }
  );
}

/** The radio: a cobalt cassette player, paper top, two lime speakers, an antenna. */
function radio(b: Buf) {
  b.pattern(
    [
      '..........w...',
      '.........w....',
      '........w.....',
      '.ppppppppppp..',
      'pPPPPPPPPPPPq.',
      'cCCCCCCCCCCCd.',
      'cLlLCiiiCLlLd.',
      'cllLCiwiClLld.',
      'cLlLCiiiCLlLd.',
      'cCCCCCCCCCCCd.',
      '.dddddddddddd.',
    ],
    1,
    3,
    { w: C.PAPER2, p: C.WHITE, P: C.PAPER, q: C.PAPER3, c: C.COB, C: C.COBD, d: C.COBDD, L: C.LIME, l: C.LIMED, i: C.INK }
  );
}

const cache = new Map<NavIconName, Buf>();

export function drawNavIcon(name: NavIconName): Buf {
  let b = cache.get(name);
  if (b) return b;
  const art = new Buf(16, 16);
  if (name === 'timer') timer(art);
  else if (name === 'forest') forest(art);
  else if (name === 'ranks') ranks(art);
  else if (name === 'me') me(art);
  else if (name === 'leaf') leaf(art);
  else if (name === 'hammer') hammer(art);
  else if (name === 'radio') radio(art);
  else flame(art, name === 'flame-cold');
  b = new Buf(NAV_ICON_SIZE, NAV_ICON_SIZE);
  b.blit(art, 1, 1);
  outline(b);
  cache.set(name, b);
  return b;
}
