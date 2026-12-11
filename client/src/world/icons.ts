/**
 * Menu icons: 16x16 full-colour sprites in the world's palette, drawn by the
 * same rules as the island (one light from the upper left, hard ramp steps,
 * white only at the hottest glint, a 1px ink outline). Each is a tiny scene
 * of the place it opens: the stopwatch, a patch of forest, the trophy, the
 * keeper, and the streak's flame.
 */
import { Buf, C, outline } from './art.ts';

export type NavIconName =
  | 'timer' | 'forest' | 'ranks' | 'me' | 'flame' | 'flame-cold' | 'leaf' | 'hammer' | 'radio'
  | 'cal' | 'sprout' | 'star' | 'gear' | 'wilt' | 'cup' | 'book' | 'scroll' | 'squad';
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

/** Shared key for the hand-placed icons below. */
const K = {
  W: C.WHITE, P: C.PAPER, Q: C.PAPER2, R: C.PAPER3,
  L: C.LIMEL, l: C.LIME, d: C.LIMED, t: C.TEAL,
  b: C.COBL, c: C.COB, C: C.COBD, D: C.COBDD, k: C.INK, s: C.ROSE,
};

/** A day: a desk calendar page, cobalt header on two rings, today in lime. */
function cal(b: Buf) {
  b.pattern(
    [
      '..R.....R...',
      'bbRbbbbbRbbc',
      'cccccccccccC',
      'CCCCCCCCCCCC',
      'WPPPPPPPPPPQ',
      'PRRPRRPRRPRQ',
      'PPPPPPPPPPPQ',
      'PRRPLlPRRPRQ',
      'PPPPldPPPPPQ',
      'PRRPRRPRRPRQ',
      'QQQQQQQQQQQR',
    ],
    2,
    2,
    K
  );
}

/** A sprout in a cobalt pot: the first two leaves. */
function sprout(b: Buf, wilted = false) {
  const leafKey = wilted ? { ...K, L: C.PAPER, l: C.PAPER2, d: C.PAPER3 } : K;
  b.pattern(
    wilted
      ? [
          '..............',
          '..............',
          '......dd......',
          '.....d..d.....',
          '....d....ld...',
          '...Ld....lld..',
          '..Lld....Lld..',
          '..lld.....d...',
          '...d....d.....',
          '.....dd.......',
        ]
      : [
          '.........LL...',
          '..LL....Llld..',
          '.Llll..Lllld..',
          '.lllld.Llldd..',
          '..llld.lldd...',
          '...dddddd.....',
          '.....dd.......',
          '.....dd.......',
          '.....dd.......',
          '.....dd.......',
        ],
    1,
    0,
    leafKey
  );
  b.pattern(
    ['.bbbbbbbbbbc..', '.cccccccccCC..', '..ccccccCCC...', '..cccccCCCC...', '...ccccCCC....', '...CCCCCCC....'],
    1,
    10,
    K
  );
  if (wilted) b.set(12, 8, C.PAPER3);
}

/** A finished session: a lime star with a white glint. */
function star(b: Buf) {
  b.pattern(
    [
      '......L......',
      '.....LLl.....',
      '.....LWl.....',
      '....LLlld....',
      'LLLLLlllllldd',
      '.LLllllllldd.',
      '..Llllllldd..',
      '...lllllldd..',
      '...llldlldd..',
      '..llldd.lldd.',
      '..ldd....ldd.',
      '.ld.......dd.',
    ],
    1,
    2,
    K
  );
}

/** Settings: a cobalt cog, lit from the upper left, with a paper hub. */
function gear(b: Buf) {
  const cx = 8, cy = 8;
  for (let y = 0; y < 16; y++)
    for (let x = 0; x < 16; x++) {
      const dx = x + 0.5 - cx, dy = y + 0.5 - cy;
      const r = Math.hypot(dx, dy);
      const a = (Math.atan2(dy, dx) / (2 * Math.PI) + 1) % 1;
      const tooth = (a * 8 + 0.25) % 1 < 0.5;
      if (r > (tooth ? 7.2 : 5.4)) continue;
      const l = side(dx / 7, dy / 7);
      if (r < 2.2) b.set(x, y, C.INK);
      else if (r < 3.4) b.set(x, y, l < 0 ? C.WHITE : C.PAPER2);
      else b.set(x, y, l < -0.35 ? C.COBL : l < 0.3 ? C.COB : C.COBD);
    }
}

/** A break: a paper mug with a cobalt band and white steam. */
function cup(b: Buf) {
  b.pattern(
    [
      '...W..W.....',
      '..W..W......',
      '...W..W.....',
      '............',
      'WPPPPPPQ....',
      'PPPPPPPQRR..',
      'cccccccCR.R.',
      'cccccccCR.R.',
      'PPPPPPPQRR..',
      'PPPPPPPQ....',
      'QPPPPPQR....',
      '.QQQQQR.....',
    ],
    2,
    2,
    K
  );
}

/** The story: an open book, its left page lit, a lime ribbon. */
function book(b: Buf) {
  b.pattern(
    [
      '..WPP...QQR..',
      '.WPPPPP.QQQQR.',
      '.PRRRPPWQRRQR.',
      '.PPPPPPWQQQQR.',
      '.PRRRRPWQRRRR.',
      '.PPPPPPWQQQQR.',
      '.PRRPPPWQRRQR.',
      '.PPPPPPWQQQQR.',
      'cccccccWCCCCCC',
      '.CCCCCCLCCCCC.',
      '.......l......',
      '......l.l.....',
    ],
    1,
    2,
    K
  );
}

/** The log: a paper scroll, rolled at both ends. */
function scroll(b: Buf) {
  b.pattern(
    [
      '.WPPPPPPPPQ.',
      'WPPPPPPPPPPQ',
      '.QQQQQQQQQR.',
      '..PPPPPPPQ..',
      '..PRRRRRPQ..',
      '..PPPPPPPQ..',
      '..PRRRRPPQ..',
      '..PPPPPPPQ..',
      '..PRRRRRPQ..',
      '..PPPPPPPQ..',
      '.WPPPPPPPPQ.',
      'WPPPPPPPPPPQ',
      '.QQQQQQQQQR.',
    ],
    2,
    1,
    K
  );
}

/** A squad: three keepers, two behind and one in front. */
function squad(b: Buf) {
  const person = (cx: number, cy: number, r: number, ramp: readonly number[]) => {
    disc(b, cx, cy + r + 2.6, r + 1.8, 2.8, (nx, ny) => (side(nx, ny) < -0.2 ? ramp[1] : ramp[2]));
    disc(b, cx, cy, r, r, (nx, ny) => (side(nx, ny) < -0.4 ? ramp[0] : side(nx, ny) < 0.35 ? ramp[1] : ramp[2]));
    disc(b, cx, cy + 0.8, r * 0.62, r * 0.55, (nx, ny) => (side(nx, ny) > 0.5 ? C.PAPER2 : C.PAPER));
    b.set(Math.floor(cx - 1), Math.floor(cy + 0.8), C.INK);
    b.set(Math.floor(cx + 1), Math.floor(cy + 0.8), C.INK);
  };
  person(3.5, 4.5, 3, [C.LIMEL, C.LIME, C.LIMED]);
  person(12.5, 4.5, 3, [C.WHITE, C.PAPER2, C.PAPER3]);
  person(8, 8, 3.4, [C.COBL, C.COB, C.COBD]);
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
  else if (name === 'cal') cal(art);
  else if (name === 'sprout') sprout(art);
  else if (name === 'wilt') sprout(art, true);
  else if (name === 'star') star(art);
  else if (name === 'gear') gear(art);
  else if (name === 'cup') cup(art);
  else if (name === 'book') book(art);
  else if (name === 'scroll') scroll(art);
  else if (name === 'squad') squad(art);
  else flame(art, name === 'flame-cold');
  b = new Buf(NAV_ICON_SIZE, NAV_ICON_SIZE);
  b.blit(art, 1, 1);
  outline(b);
  cache.set(name, b);
  return b;
}
