/**
 * Landmarks: the buildings and keepsakes the island earns (cabin, signpost,
 * stone lanterns, bench, gate). Each is modelled in world units with the
 * isometric modeller in ./iso, so they sit on the tiles at the same angle,
 * take light from the same side and share one set of rules:
 *
 *  - top face > lit left face > shaded right face, in hard ramp steps
 *  - detail lives on surfaces (planks, shingles, panes) and follows them
 *  - a 1px highlight on edges that face the light, nothing noisy inside
 *  - lime light (LIMEL, a WHITE core) only where something glows
 *  - a 1px ink outline around the whole silhouette (outline())
 */
import { Buf, C, outline } from './art.ts';
import { Iso, PAPER_BOX } from './iso.ts';

const STONE = PAPER_BOX(C.PAPER, C.PAPER2, C.PAPER3);
const TIMBER = PAPER_BOX(C.COB, C.COBD, C.COBDD);
const LACQUER = PAPER_BOX(C.COBL, C.COB, C.COBD);
const DARK = PAPER_BOX(C.COBD, C.COBDD, C.INK);

function done(b: Buf) {
  outline(b);
  return b;
}

// ── Cabin ────────────────────────────────────────────────────────────────────
/**
 * Grandma's cabin: plastered walls in a cobalt timber frame on a stone
 * footing, a gabled shingle roof with the ridge along X, a lit four-pane
 * window and a door on the front, a round window in the gable, a chimney.
 */
export function drawCabin(): Buf {
  const b = new Buf(50, 56);
  const m = new Iso(b, 25, 46);
  const X = 10; // half length (along X)
  const Y = 7; // half depth (along Y)
  const F = 2; // footing height
  const W = 15; // wall top
  const R = 24; // ridge height
  const E = 1.5; // eave overhang past the walls (along Y)
  const G = 1; // verge overhang past the gable (along X)
  const slope = (R - W) / Y;
  const roofZ = (y: number) => R - slope * Math.abs(y);

  // chimney rises behind the ridge; the roof covers its foot
  m.box(2.5, -5, W, 5.5, -2.5, R + 3, STONE);
  m.box(2, -5.5, R + 3, 6, -2, R + 4, DARK);

  // back roof plane: only its upper edge shows past the ridge
  m.poly([[-X - G, -Y - E, roofZ(Y + E)], [X + G, -Y - E, roofZ(Y + E)], [X + G, 0, R], [-X - G, 0, R]], C.COBD);

  // stone footing with mortar joints
  m.box(-X - 0.5, -Y - 0.5, 0, X + 0.5, Y + 0.5, F, {
    top: C.PAPER,
    left: x => ((x % 4) + 4) % 4 < 0.7 ? C.PAPER3 : C.PAPER2,
    right: (_x, y) => ((y % 4) + 4) % 4 < 0.7 ? C.COBDD : C.PAPER3,
  });

  // front wall (+Y, lit): plaster in a timber frame, window and door
  const beam = (z: number) => z > W - 1 || z < F + 1 || Math.abs(z - 9.5) < 0.5;
  m.faceY(Y, -X, X, F, W, (x, _y, z) => {
    if (x > -8 && x < -2 && z > 6 && z < 13) {
      // four panes with a cross mullion; the frame is timber
      if (x < -7.3 || x > -2.7 || z < 6.7 || z > 12.3 || Math.abs(x + 5) < 0.45 || Math.abs(z - 9.5) < 0.45) return C.COBDD;
      if (x < -6.3 && z > 11.2) return C.WHITE;
      return z < 9.5 && x > -5 ? C.LIMED : C.LIMEL;
    }
    if (x > 1.5 && x < 6.5 && z < 12.5) {
      if (x < 2.1 || x > 5.9 || z > 11.9) return C.COBDD;
      if (z > 8.5 && z < 11 && x > 3 && x < 5) return z > 10.2 && x < 3.6 ? C.WHITE : C.LIMEL;
      if (Math.abs(x - 5.2) < 0.4 && Math.abs(z - 6.5) < 0.5) return C.LIMEL;
      return Math.abs(x - 4) < 0.4 ? C.COBDD : C.COBD;
    }
    if (x < -X + 1 || x > X - 1 || beam(z)) return C.COBD;
    return C.PAPER;
  });
  // side wall (+X, shade) with its gable and a round window
  m.faceX(X, -Y, Y, F, W, (_x, y, z) => (y < -Y + 1 || y > Y - 1 || beam(z) ? C.COBDD : C.PAPER2));
  m.poly([[X, -Y, W], [X, Y, W], [X, 0, R]], (_x, y, z) => {
    const d = Math.hypot(y, (z - 18.5) * 1.15);
    if (d < 1.6) return y < 0 && z > 18.5 ? C.LIMEL : C.LIMED;
    if (d < 2.6) return C.COBDD;
    return C.PAPER2;
  });
  // the roof's thickness at the verge
  m.poly([[X + G, 0, R], [X + G, Y + E, roofZ(Y + E)], [X + G, Y + E, roofZ(Y + E) - 1], [X + G, 0, R - 1]], C.COBDD);
  m.poly([[X + G, -Y - E, roofZ(Y + E)], [X + G, 0, R], [X + G, 0, R - 1], [X + G, -Y - E, roofZ(Y + E) - 1]], C.COBDD);

  // front roof plane: shingle courses with staggered joints, a lit ridge
  // course and a dark drip edge
  const course = 2.4;
  m.poly([[-X - G, 0, R], [X + G, 0, R], [X + G, Y + E, roofZ(Y + E)], [-X - G, Y + E, roofZ(Y + E)]], (x, y) => {
    if (y < 1) return C.COBL;
    if (y > Y + E - 0.9) return C.COBDD;
    const row = Math.floor((y - 1) / course);
    const v = y - 1 - row * course;
    if (v > course - 0.7) return C.COBD; // shadow under each course
    const u = (((x + (row & 1) * 1.75) % 3.5) + 3.5) % 3.5;
    return u < 0.55 ? C.COBD : C.COB;
  });
  m.line([-X - G, 0, R + 0.5], [X + G, 0, R + 0.5], C.COBL);

  // doorstep, and a flower box under the window
  m.box(1.5, Y + 0.5, 0, 6.5, Y + 2.5, 1, STONE);
  m.box(-8.5, Y, 4.5, -1.5, Y + 1.5, 6, PAPER_BOX(C.LIMED, C.TEAL, C.PINE));
  for (const [x, c] of [[-7.5, C.WHITE], [-6, C.LIMEL], [-4.5, C.WHITE], [-3, C.LIMEL]] as const) m.dot(x, Y + 0.8, 6.9, c);
  return done(b);
}

// ── Signpost ─────────────────────────────────────────────────────────────────
/** A post with two arrow boards, one pointing each way, lettered in ink. */
export function drawSign(): Buf {
  const b = new Buf(30, 34);
  const m = new Iso(b, 15, 26);
  m.box(-2.5, -2.5, 0, 2.5, 2.5, 1, STONE);
  m.box(-1, -1, 1, 1, 1, 18, TIMBER);
  m.box(-1.5, -1.5, 18, 1.5, 1.5, 19, LACQUER);

  /** A board on the plane Y = 1..2, from x0 to x1, its arrow tip at `tip`. */
  const board = (x0: number, x1: number, tip: number, z0: number, z1: number, face: number, top: number, edge: number) => {
    const zm = (z0 + z1) / 2;
    const outlinePts: [number, number, number][] =
      tip > x1
        ? [[x0, 2, z0], [x1, 2, z0], [tip, 2, zm], [x1, 2, z1], [x0, 2, z1]]
        : [[tip, 2, zm], [x0, 2, z0], [x1, 2, z0], [x1, 2, z1], [x0, 2, z1]];
    m.faceZ(z1, x0, x1, 1, 2, top);
    m.poly(outlinePts, (x, _y, z) => {
      if (z < z0 + 0.8) return edge;
      // two words, brushed as solid strokes
      const u = x - x0;
      const v = z - z0;
      const word = (u > 1.5 && u < 4.5) || (u > 5.5 && u < x1 - x0 - 1.5);
      return word && v > 1.9 && v < 2.9 ? C.INK : face;
    });
  };
  board(-5, 6, 8.5, 12.5, 17, C.LIMEL, C.WHITE, C.LIMED);
  board(-5.5, 4, -8, 6, 10.5, C.PAPER, C.WHITE, C.PAPER3);
  return done(b);
}

// ── Stone lantern ────────────────────────────────────────────────────────────
/** A tōrō: plinth, shaft, platform, a firebox with lit windows, a pointed cap. */
export function drawLantern(): Buf {
  const b = new Buf(28, 40);
  const m = new Iso(b, 14, 30);
  m.box(-4.5, -4.5, 0, 4.5, 4.5, 1.5, STONE);
  m.box(-3, -3, 1.5, 3, 3, 2.5, STONE);
  m.box(-2, -2, 2.5, 2, 2, 10, {
    top: C.PAPER,
    left: (_x, _y, z) => (Math.abs(z - 6.5) < 0.5 ? C.PAPER3 : C.PAPER2),
    right: (_x, _y, z) => (Math.abs(z - 6.5) < 0.5 ? C.COBDD : C.PAPER3),
  });
  m.box(-4, -4, 10, 4, 4, 11.5, STONE);
  // firebox: big lit windows, the light side brighter
  const win = (u: number, z: number) => Math.abs(u) < 2 && z > 12.5 && z < 17;
  m.box(-3, -3, 11.5, 3, 3, 18, {
    top: C.PAPER,
    left: (x, _y, z) => (win(x, z) ? (Math.abs(x) < 0.9 && z > 13.5 && z < 16 ? C.WHITE : C.LIMEL) : C.PAPER2),
    right: (_x, y, z) => (win(y, z) ? (Math.abs(y) < 0.9 && z > 13.5 && z < 16 ? C.LIMEL : C.LIMED) : C.PAPER3),
  });
  // cap: a pyramid, each face lit by how much it turns to the upper left
  const H = 18;
  const A = 23;
  const r = 5.5;
  m.poly([[-r, -r, H], [r, -r, H], [0, 0, A]], C.PAPER2); // faces -Y (up-right)
  m.poly([[-r, -r, H], [-r, r, H], [0, 0, A]], C.WHITE); // faces -X (up-left)
  m.poly([[-r, r, H], [r, r, H], [0, 0, A]], C.PAPER); // faces +Y (down-left)
  m.poly([[r, -r, H], [r, r, H], [0, 0, A]], C.PAPER3); // faces +X (down-right)
  // finial
  m.box(-0.75, -0.75, A - 0.5, 0.75, 0.75, A + 1.5, STONE);
  m.dot(0, 0, A + 2.6, C.PAPER);
  return done(b);
}

// ── Bench ────────────────────────────────────────────────────────────────────
/** A slatted bench along X with a backrest, on cobalt legs. */
export function drawBench(): Buf {
  const b = new Buf(30, 26);
  const m = new Iso(b, 15, 17);
  const L = 7.5;
  // back legs and backrest posts first, then the seat, then the front legs
  for (const x of [-6, 5]) m.box(x, -2.5, 0, x + 1, -1.5, 11, TIMBER);
  m.box(-L, -2.6, 8, L, -1.8, 9.2, PAPER_BOX(C.WHITE, C.PAPER, C.PAPER2));
  m.box(-L, -2.6, 10.2, L, -1.8, 11.4, PAPER_BOX(C.WHITE, C.PAPER, C.PAPER2));
  for (const x of [-6, 5]) m.box(x, 1, 0, x + 1, 2, 4, TIMBER);
  m.box(-6.5, -1.8, 3.5, 6.5, 2.4, 4, DARK);
  for (const y of [-1.8, -0.3, 1.2]) m.box(-L, y, 4, L, y + 1.1, 5, PAPER_BOX(C.WHITE, C.PAPER2, C.PAPER3));
  return done(b);
}

// ── Gate ─────────────────────────────────────────────────────────────────────
/**
 * A cobalt gate facing the open sky: two pillars on stone feet, a tie beam
 * with a plaque, and a top beam whose ends sweep upward.
 */
export function drawGate(): Buf {
  const b = new Buf(46, 52);
  const m = new Iso(b, 23, 38);
  const P = 8.5; // pillar offset along X
  for (const px of [-P, P]) {
    m.box(px - 2.5, -2.5, 0, px + 2.5, 2.5, 1.5, STONE);
    m.box(px - 1.5, -1.5, 1.5, px + 1.5, 1.5, 4, DARK);
    m.box(px - 1.25, -1.25, 4, px + 1.25, 1.25, 25, {
      top: C.COBL,
      left: (x) => (x < px - 0.6 ? C.COBL : C.COB),
      right: C.COBD,
    });
  }
  // tie beam (nuki) through both pillars
  m.box(-P - 4, -0.75, 18, P + 4, 0.75, 19.75, LACQUER);
  // plaque between the beams, with one brushed stroke
  m.box(-2.5, 0.75, 19.75, 2.5, 1.75, 24, {
    top: C.PAPER,
    left: (x, _y, z) => {
      if (x < -1.9 || x > 1.9 || z < 20.3 || z > 23.4) return C.COBDD;
      return Math.abs(x + (z - 22) * 0.5) < 0.6 && z > 20.8 && z < 23 ? C.INK : C.PAPER;
    },
    right: C.COBDD,
  });
  // top beam (kasagi): a dark lower tier, a lacquered upper tier, upswept ends
  m.box(-P - 4.5, -1.5, 24, P + 4.5, 1.5, 25.5, DARK);
  m.box(-P - 6, -2, 25.5, P + 6, 2, 27, LACQUER);
  // the ends sweep up: a step at each tip
  for (const sx of [-1, 1]) {
    const x = sx * (P + 6);
    m.box(Math.min(x, x - sx * 2.5), -2, 27, Math.max(x, x - sx * 2.5), 2, 28.5, LACQUER);
  }
  m.line([-P - 3.5, 2, 27], [P + 3.5, 2, 27], C.COBL);
  return done(b);
}

// ── Wishing well ─────────────────────────────────────────────────────────────
/** A stone well with dark water, two timber posts, a little shingle roof and a bucket. */
export function drawWell(): Buf {
  const b = new Buf(34, 44);
  const m = new Iso(b, 17, 32);
  const R = 5.5;
  // back posts first, so the roof and front posts overlap them correctly
  m.box(-R + 0.5, -1, 7, -R + 2, 0.5, 19, TIMBER);
  // stone ring: a box with water in its top, mortar courses on the sides
  m.box(-R, -R, 0, R, R, 7, {
    top: (x, y) => (Math.abs(x) < R - 1.5 && Math.abs(y) < R - 1.5 ? (x + y < -3 ? C.COBL : C.COBD) : C.PAPER),
    left: (x, _y, z) => (Math.abs(z - 3.5) < 0.5 || (Math.abs(((x + (z > 3.5 ? 2 : 0)) % 4 + 4) % 4) < 0.6 && z > 0.5) ? C.PAPER3 : C.PAPER2),
    right: (_x, y, z) => (Math.abs(z - 3.5) < 0.5 || (Math.abs(((y + (z > 3.5 ? 2 : 0)) % 4 + 4) % 4) < 0.6 && z > 0.5) ? C.COBDD : C.PAPER3),
  });
  // crossbar with the rope and a bucket hanging over the water
  m.box(-R + 1, -0.5, 17, R - 1, 0.5, 18, DARK);
  m.line([0, 0, 17], [0, 0, 11], C.PAPER2);
  m.box(-1.2, -1.2, 9, 1.2, 1.2, 11, PAPER_BOX(C.COBL, C.COB, C.COBD));
  m.box(R - 2, -1, 7, R - 0.5, 0.5, 19, TIMBER);
  // a small gabled roof, ridge along X
  const H = 19;
  const A = 23.5;
  const E = 3.5;
  m.poly([[-R - 1, -E, H], [R + 1, -E, H], [R + 1, 0, A], [-R - 1, 0, A]], C.COBD);
  m.poly([[-R - 1, 0, A], [R + 1, 0, A], [R + 1, E, H], [-R - 1, E, H]], (x, y) => (y < 0.8 ? C.COBL : y > E - 0.8 ? C.COBDD : ((x % 2) + 2) % 2 < 0.5 ? C.COBD : C.COB));
  m.poly([[R + 1, -E, H], [R + 1, 0, A], [R + 1, E, H]], C.COBDD);
  return done(b);
}

// ── Fence ────────────────────────────────────────────────────────────────────
/**
 * One tile of fence: two posts and two rails, along X or along Y. The world
 * turns each tile to follow its fence neighbours, so runs of fence join up.
 */
export function drawFence(axis: 'x' | 'y'): Buf {
  const b = new Buf(26, 22);
  const m = new Iso(b, 13, 15);
  const along = (u0: number, u1: number, v0: number, v1: number, z0: number, z1: number) =>
    axis === 'x' ? m.box(u0, v0, z0, u1, v1, z1, LACQUER) : m.box(v0, u0, z0, v1, u1, z1, LACQUER);
  const post = (u: number) => (axis === 'x' ? m.box(u - 0.75, -0.75, 0, u + 0.75, 0.75, 7.5, TIMBER) : m.box(-0.75, u - 0.75, 0, 0.75, u + 0.75, 7.5, TIMBER));
  // the far post, the rails, then the near post (draw order = depth)
  post(-7);
  along(-8, 8, -0.4, 0.4, 5, 6);
  along(-8, 8, -0.4, 0.4, 2.5, 3.5);
  post(7);
  return done(b);
}

// ── Keepsakes ────────────────────────────────────────────────────────────────
// Things the story leaves on the island, one per chapter that gives one.
// Never sold in the shop: Mio hands them over.

const PAPER_WHITE = PAPER_BOX(C.WHITE, C.PAPER, C.PAPER2);

/** Grandma's rocking chair (chapter 2): cobalt frame, curved rockers, a paper cushion. */
export function drawChair(): Buf {
  const b = new Buf(24, 30);
  const m = new Iso(b, 12, 22);
  // rockers: a low arc along X on each side
  for (const y of [-2.6, 2]) for (let x = -5; x <= 5; x += 1) m.box(x, y, 0.6 + (x * x) / 40, x + 1, y + 0.6, 1.4 + (x * x) / 40, DARK);
  for (const x of [-3.5, 3]) for (const y of [-2.6, 2]) m.box(x, y, 1, x + 0.8, y + 0.6, 5, TIMBER);
  m.box(-4, -2.8, 5, 4, 2.8, 6, TIMBER);
  m.box(-3.6, -2.4, 6, 3.6, 2.4, 6.8, PAPER_WHITE); // cushion
  // the back: two posts and slats, leaning a little
  for (const y of [-2.6, 2]) m.box(-4, y, 6, -3.2, y + 0.6, 14, TIMBER);
  for (const z of [8, 10.5, 13]) m.box(-4, -2.4, z, -3.4, 2.4, z + 1, LACQUER);
  return done(b);
}

/** A mailbox on a post (chapter 13): letters and cranes arrive here. */
export function drawMailbox(): Buf {
  const b = new Buf(20, 34);
  const m = new Iso(b, 10, 26);
  m.box(-1.5, -1.5, 0, 1.5, 1.5, 1, STONE);
  m.box(-0.6, -0.6, 1, 0.6, 0.6, 9, TIMBER);
  m.box(-3.5, -2.2, 9, 3.5, 2.2, 13, { top: C.COBL, left: C.COB, right: C.COBD });
  // rounded lid and the little flag (up: there's mail)
  m.box(-3.5, -2, 13, 3.5, 2, 14, PAPER_BOX(C.COBL, C.COBL, C.COB));
  m.box(3.5, 1.4, 10, 4, 1.9, 17, PAPER_BOX(C.PAPER, C.PAPER, C.PAPER2));
  m.box(3.5, 1.4, 15, 4, 3.8, 17, PAPER_BOX(C.LIMEL, C.LIME, C.LIMED));
  m.dot(-3.6, 0, 11, C.INK); // the slot
  return done(b);
}

/** A paper crane on a stone (chapter 8): Sora's, folded wrong on the left wing. */
export function drawCrane(): Buf {
  const b = new Buf(26, 28);
  const m = new Iso(b, 13, 21);
  m.box(-3, -3, 0, 3, 3, 2, STONE);
  m.box(-2, -2, 2, 2, 2, 3, STONE);
  // body: a folded diamond, wings spread on Y, neck and tail up on X
  m.poly([[0, 0, 4], [-4.5, 0, 6], [0, 0, 7.5]], C.WHITE);
  m.poly([[0, 0, 4], [4, 0, 6.5], [0, 0, 7.5]], C.PAPER);
  m.poly([[-4.5, 0, 6], [-6, 0, 10], [-5, 0, 6.5]], C.PAPER2); // neck
  m.poly([[4, 0, 6.5], [6, 0, 9.5], [4.8, 0, 6.8]], C.PAPER2); // tail
  m.poly([[0, 0, 7.5], [-1, -6, 8.5], [1.5, 0, 6.8]], C.WHITE); // right wing
  m.poly([[0, 0, 7.5], [0.5, 5, 10], [1.5, 0, 6.8]], C.PAPER3); // left wing, bent the wrong way
  return done(b);
}

/** The Driftfolk's patchwork flag on a pole (chapter 14). */
export function drawFlag(): Buf {
  const b = new Buf(26, 46);
  const m = new Iso(b, 9, 38);
  m.box(-1.5, -1.5, 0, 1.5, 1.5, 1, STONE);
  m.box(-0.5, -0.5, 1, 0.5, 0.5, 24, PAPER_BOX(C.PAPER, C.PAPER2, C.PAPER3));
  // patches: cobalt, lime, paper, sewn into one flag along X
  const patch = (x: number, z: number) => ((Math.floor(x / 3) + Math.floor(z / 3)) % 3 === 0 ? C.COB : (Math.floor(x / 3) + Math.floor(z / 3)) % 3 === 1 ? C.LIME : C.PAPER);
  m.faceY(0, 0.5, 11, 15, 23, (x, _y, z) => (Math.abs(z - 19) < 0.4 ? C.INK : patch(x, z)));
  m.dot(0, 0, 25, C.LIMEL);
  return done(b);
}

/** A shoot of the Heartwood in a ring of stones (chapter 23): it glows. */
export function drawSapling(): Buf {
  const b = new Buf(28, 34);
  const m = new Iso(b, 14, 26);
  for (let a = 0; a < 8; a++) {
    const x = Math.cos((a / 8) * Math.PI * 2) * 4.5;
    const y = Math.sin((a / 8) * Math.PI * 2) * 4.5;
    m.box(x - 0.9, y - 0.9, 0, x + 0.9, y + 0.9, 1.6, STONE);
  }
  m.box(-0.4, -0.4, 0, 0.4, 0.4, 9, PAPER_BOX(C.PAPER, C.PAPER2, C.PAPER3));
  // three bright leaves and a glow at the tip
  m.poly([[0, 0, 6], [-3.5, 0, 8.5], [0, 0, 8]], C.LIME);
  m.poly([[0, 0, 7.5], [0, -3.5, 10], [0, 0, 9.5]], C.LIMEL);
  m.poly([[0, 0, 8.5], [3, 0, 11], [0, 0, 10.5]], C.LIMED);
  m.dot(0, 0, 11, C.WHITE);
  m.dot(0, 0, 12, C.LIMEL);
  return done(b);
}
