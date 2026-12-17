/**
 * Canvas renderer for the island.
 *
 * Draws palette-indexed sprites at whole-number device-pixel scales so every
 * art pixel is a crisp square, on any screen. A camera pans (drag, arrows),
 * zooms in whole steps (wheel, pinch, +/-), and can glide to a plot. Life is
 * added in small doses: trees sway a pixel, clouds drift, birds pass, blooms
 * sparkle, the island bobs; at night the palette swaps and fireflies come out.
 */
import {
  Buf, C, PAL_DAY, PAL_NIGHT, type MioPose, drawButterfly, drawCloud, drawMarker, drawMio, drawSparkle, drawTree, flipX, hash2,
  quantizeGrowth, swayFrame,
} from './art';
import type { Vfx } from './vfx';

// pixelfx is only needed for celebrations: load it on first use, off the main bundle.
let vfxMod: typeof import('./vfx') | null = null;
let vfxLoading: Promise<unknown> | null = null;
const loadVfx = () => (vfxLoading ??= import('./vfx').then(m => (vfxMod = m)));
import { type Drawable, ITEM_PROP, type Plot, type Prop, type World, drawables, paintGround, propSprite, tileAt, tileCenter } from './world';
import { type Pt, type Trip, Walk } from './walk';
import { ISLETS, type IsletArt, type IsletSpec, TIERS, drawBank, isletReady, isletSize, lifeOf, paintIslet } from './islets';
import type { ItemId } from '../../../src/shared/island';

export { bufToCanvas } from './canvas';
import { bufToCanvas } from './canvas';

interface Sprite {
  cv: HTMLCanvasElement;
  buf: Buf;
  /** First opaque row (for placing markers above the crown). */
  top: number;
}

function makeSprite(buf: Buf, night: boolean): Sprite {
  let top = 0;
  outer: for (let y = 0; y < buf.h; y++) for (let x = 0; x < buf.w; x++) if (buf.px[y * buf.w + x]) { top = y; break outer; }
  return { cv: bufToCanvas(buf, night), buf, top };
}

export interface Hit {
  plot?: Plot;
  /** The cabin or anything the player placed. */
  prop?: Prop;
  companion?: boolean;
}

/** What build mode has picked up: a tree (by its day) or a placed item. */
export type Carry = { kind: 'tree'; date: string } | { kind: 'item'; uid: string; item: ItemId };

/**
 * Build mode. While set, tapping (or dragging) a tree or a placed item picks
 * it up, a ghost follows the pointer snapped to tiles over a green or red
 * tile, and tapping (or releasing) drops it. The page owns the rules.
 */
export interface Editor {
  carry: Carry | null;
  canPlace: (i: number, j: number) => boolean;
  onPick: (c: Carry) => void;
  onDrop: (i: number, j: number) => void;
}

export interface RendererOptions {
  interactive?: boolean;
  onSelect?: (plot: Plot | null) => void;
  onHover?: (hit: Hit | null, at: { x: number; y: number } | null) => void;
  /** Mio was tapped. */
  onCompanion?: () => void;
  /** Today's tree reached a new named stage (live growth). */
  onStageUp?: (stage: number) => void;
}

type CompanionMode = 'island' | 'grove';
const STAGE_SHOUT = ['SEED', 'SPROUT!', 'SAPLING!', 'YOUNG TREE!', 'FULL TREE!'];
interface Mio {
  mode: CompanionMode;
  x: number;
  y: number;
  /** Waypoints still ahead of her. */
  path: Pt[];
  pose: MioPose;
  facing: 1 | -1;
  until: number;
  cheerUntil: number;
  /** The tree she is on her way to water, or watering. */
  water: Trip['water'] | null;
  asleep: boolean;
  /** Where the water lands: the base of the tree she is tending. */
  aim: { x: number; y: number } | null;
}

/** A dead (or waking) island in the sky around yours. */
interface Islet {
  spec: IsletSpec;
  life: number;
  /** Bottom centre, in world px, as seen from the home view. */
  x: number;
  y: number;
  w: number;
  h: number;
}
/** A box the scenery keeps clear of, in CSS px; negative x / y count from the right / bottom. */
export interface Avoid { x: number; y: number; w: number; h: number }

interface Cloud { x: number; y: number; speed: number; seed: number; big: boolean; far: boolean }
interface Particle { x: number; y: number; vx: number; vy: number; life: number; max: number; color: number }
interface Sparkle { x: number; y: number; t0: number }

const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export class WorldRenderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private opts: RendererOptions;
  private world: World | null = null;
  private ground: { cv: HTMLCanvasElement; ox: number; oy: number } | null = null;
  private items: Drawable[] = [];
  private night = false;
  private cache = new Map<string, Sprite>();
  private W = 0;
  private H = 0;
  private dpr = 1;
  private cam = { x: 0, y: 0, z: 3 };
  private goal: { x: number; y: number; z: number } | null = null;
  private raf = 0;
  private last = 0;
  private running = false;
  private hover: Hit | null = null;
  private selected: string | null = null;
  private editor: Editor | null = null;
  private ghost: { i: number; j: number } | null = null;
  private carryDrag: { x: number; y: number; moved: boolean } | null = null;
  private clouds: Cloud[] = [];
  private islets: Islet[] = [];
  /** Where the pointer is on screen (-1 … 1), eased: the sky shifts a little with it. */
  private look = { x: 0, y: 0, tx: 0, ty: 0 };
  private isletsKey = '';
  private avoid: Avoid[] = [];
  /** The view the sky was arranged for. */
  private home: { x: number; y: number; z: number } | null = null;
  private particles: Particle[] = [];
  private sparkles = new Map<string, Sparkle[]>();
  private liveDate: string | null = null;
  private liveTimer = 0;
  private dirty = true;
  private still = reducedMotion();
  private pointers = new Map<number, { x: number; y: number }>();
  private drag: { x: number; y: number; cx: number; cy: number; moved: boolean } | null = null;
  private pinch: { d: number } | null = null;
  private wheelAcc = 0;
  private userMoved = false;
  /** Screen area covered by HUD panels (device px), so framing avoids it. */
  private inset = { l: 0, r: 0, t: 0, b: 0 };
  private mode: { kind: 'all' } | { kind: 'focus'; date: string; scale: number } = { kind: 'all' };
  private cleanup: (() => void)[] = [];
  private interactive = false;
  private mio: Mio | null = null;
  /** Where Mio can walk on this island. */
  private nav: Walk | null = null;
  private mioAlert = false;
  private pops = new Map<string, number>(); // plot date → time a growth step landed
  private rings: { x: number; y: number; t0: number }[] = [];
  private now = 0;
  private vfx: Vfx | null = null;

  /** Turn pan / zoom / picking on or off without rebuilding anything. */
  setInteractive(on: boolean) {
    this.interactive = on;
    this.canvas.style.cursor = on ? 'grab' : 'default';
    this.canvas.style.touchAction = on ? 'none' : 'auto';
    if (!on && this.hover) {
      this.hover = null;
      this.dirty = true;
      this.opts.onHover?.(null, null);
    }
  }

  constructor(canvas: HTMLCanvasElement, opts: RendererOptions = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
    this.opts = opts;
    this.interactive = !!opts.interactive;
    this.bindInput();
    const vis = () => (document.hidden ? this.stop() : this.start());
    document.addEventListener('visibilitychange', vis);
    const look = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || this.still) return;
      this.look.tx = (2 * e.clientX) / window.innerWidth - 1;
      this.look.ty = (2 * e.clientY) / window.innerHeight - 1;
    };
    window.addEventListener('pointermove', look, { passive: true });
    this.cleanup.push(() => window.removeEventListener('pointermove', look));
    this.cleanup.push(() => document.removeEventListener('visibilitychange', vis));
  }

  // ── public API ─────────────────────────────────────────────────────────────
  setWorld(world: World) {
    const prev = this.world;
    this.world = world;
    const g = paintGround(world);
    this.ground = { cv: bufToCanvas(g.buf, this.night), ox: g.ox, oy: g.oy };
    this.groundBuf = g;
    this.items = drawables(world);
    this.nav = null; // rebuilt when Mio next needs it
    // celebrate any plot that grew since the last world: a small pop for every
    // growth step, a big burst (and Mio's cheer) for every new named stage
    if (prev && prev.id !== world.id) {
      // a different scene (island ⇄ grove): cut to it, no celebrations
      this.userMoved = false;
      this.goal = null;
      this.mode = { kind: 'all' };
      this.fitAll(false);
    } else if (prev) {
      const before = new Map(prev.plots.map(p => [p.date, quantizeGrowth(p.growth ?? p.stage)]));
      for (const p of world.plots) {
        const b = before.get(p.date);
        const g = quantizeGrowth(p.growth ?? p.stage);
        if (b === undefined || g <= b || p.withered || p.fallow) continue;
        this.pops.set(p.date, this.now);
        this.leaves(p);
        const d0 = drawables(world).find(i => i.plot?.date === p.date);
        const fx = this.still ? null : this.ensureVfx();
        if (fx && d0 && Math.floor(g) === Math.floor(b)) fx.burst(d0.x, d0.y - 10 - g * 6);
        if (fx && d0 && Math.floor(g) > Math.floor(b))
          fx.levelUp(d0.x, d0.y, STAGE_SHOUT[Math.floor(g)] ?? 'GROWN!', drawTree({ species: p.species, stage: p.stage, glow: p.glow, seed: p.seed, growth: g }), this.night);
        if (Math.floor(g) > Math.floor(b)) {
          this.burst(p);
          const d = drawables(world).find(i => i.plot?.date === p.date);
          if (d) this.rings.push({ x: d.x, y: d.y, t0: this.now });
          if (this.mio) this.mio.cheerUntil = this.now + 2.4;
          this.opts.onStageUp?.(Math.floor(g));
        }
      }
    }
    if (this.mio) this.placeMio(this.mio.mode, false);
    if (!prev) this.seedClouds();
    if (!prev) this.reframe(false);
    this.arrangeSky();
    this.dirty = true;
  }
  private groundBuf: ReturnType<typeof paintGround> | null = null;

  setNight(night: boolean) {
    if (night === this.night) return;
    this.night = night;
    this.cache.clear();
    this.isletCache.clear();
    if (this.groundBuf) this.ground = { cv: bufToCanvas(this.groundBuf.buf, night), ox: this.groundBuf.ox, oy: this.groundBuf.oy };
    this.dirty = true;
  }

  /** Show Mio on this world: wandering the island, or tending the grove. */
  setCompanion(mode: CompanionMode | null) {
    if (!mode) {
      this.mio = null;
    } else if (!this.mio || this.mio.mode !== mode) {
      if (mode === 'grove') void loadVfx();
      this.mio = { mode, x: 0, y: 0, path: [], pose: 'idle', facing: 1, until: 0, cheerUntil: 0, water: null, asleep: false, aim: null };
      this.placeMio(mode, true);
    }
    this.dirty = true;
  }

  /** pixelfx frame covering the current world (made on first use). */
  private ensureVfx() {
    if (!this.world) return null;
    if (!vfxMod) {
      void loadVfx();
      return null;
    }
    const b = this.world.bounds;
    const x0 = Math.floor(b.x0 - 90);
    const y0 = Math.floor(b.y0 - 90);
    const w = Math.ceil(b.x1 - b.x0 + 180);
    const h = Math.ceil(b.y1 - b.y0 + 120);
    if (!this.vfx || this.vfx.x0 !== x0 || this.vfx.y0 !== y0 || this.vfx.frame.w !== w || this.vfx.frame.h !== h) {
      this.vfx = new vfxMod.Vfx(x0, y0, w, h);
    }
    return this.vfx;
  }

  /** A "!" over Mio's head: she has something to tell you. */
  setCompanionAlert(on: boolean) {
    this.mioAlert = on;
    this.dirty = true;
  }

  private placeMio(mode: CompanionMode, snap: boolean) {
    if (!this.mio || !this.world) return;
    if (mode === 'grove') {
      const d = drawables(this.world).find(i => i.kind === 'tree');
      if (!d) return;
      // close enough that the can's spout is just short of the trunk
      const hx = d.x - 14;
      const hy = d.y + 3;
      this.mio.path = snap ? [] : [{ x: hx, y: hy }];
      this.mio.aim = { x: d.x, y: d.y - 1 };
      if (snap) {
        this.mio.x = hx;
        this.mio.y = hy;
      }
      this.mio.facing = 1;
    } else if (snap) {
      const c = tileCenter(1, 0);
      this.mio.x = c.x;
      this.mio.y = c.y + 2;
      this.mio.path = [];
    }
  }

  /** Turn build mode on (with its rules and callbacks) or off. */
  setEditor(ed: Editor | null) {
    if (!ed?.carry) this.ghost = null;
    else if (!this.ghost) this.ghost = this.tileOf(ed.carry);
    this.editor = ed;
    this.hover = null;
    this.dirty = true;
  }

  /** Where a carried thing stands now, if it is on the island. */
  private tileOf(c: Carry): { i: number; j: number } | null {
    if (!this.world) return null;
    if (c.kind === 'tree') {
      const p = this.world.plots.find(q => q.date === c.date);
      return p ? { i: p.i, j: p.j } : null;
    }
    const pr = this.world.props.find(q => q.uid === c.uid);
    if (pr) return { i: pr.i, j: pr.j };
    return null;
  }

  private carryOfHit(hit: Hit | null): Carry | null {
    if (hit?.plot) return { kind: 'tree', date: hit.plot.date };
    if (hit?.prop?.uid && hit.prop.item) return { kind: 'item', uid: hit.prop.uid, item: hit.prop.item };
    return null;
  }

  private isCarried(d: Drawable) {
    const c = this.editor?.carry;
    if (!c) return false;
    return c.kind === 'tree' ? d.plot?.date === c.date : d.prop?.uid === c.uid;
  }

  setSelected(date: string | null) {
    this.selected = date;
    this.dirty = true;
  }

  /** Emit growth sparks from a plot while a session runs. */
  setLive(date: string | null) {
    this.liveDate = date;
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    this.dpr = Math.max(1, window.devicePixelRatio || 1);
    const W = Math.max(1, Math.round(rect.width * this.dpr));
    const H = Math.max(1, Math.round(rect.height * this.dpr));
    if (W === this.W && H === this.H) return;
    this.W = W;
    this.H = H;
    this.canvas.width = W;
    this.canvas.height = H;
    this.reframe(false);
    this.dirty = true;
  }

  /** Reserve screen space for HUD panels (CSS px). */
  setInsets(i: { left?: number; right?: number; top?: number; bottom?: number }) {
    const d = Math.max(1, window.devicePixelRatio || 1);
    const next = { l: (i.left ?? 0) * d, r: (i.right ?? 0) * d, t: (i.top ?? 0) * d, b: (i.bottom ?? 0) * d };
    if (next.l === this.inset.l && next.r === this.inset.r && next.t === this.inset.t && next.b === this.inset.b) return;
    this.inset = next;
    this.reframe(true);
  }

  private reframe(animate: boolean) {
    if (this.userMoved) return;
    if (this.mode.kind === 'all') this.fitAll(animate);
    else this.focusOn(this.mode.date, this.mode.scale, animate);
  }

  /** Whole-island view. */
  fitAll(animate = true) {
    if (!this.world || !this.W) return;
    const b = this.world.bounds;
    this.mode = { kind: 'all' };
    const fw = this.W - this.inset.l - this.inset.r;
    const fh = this.H - this.inset.t - this.inset.b;
    // the biggest whole-pixel zoom that fits; a rim that just misses may spill a little
    const fit = Math.min(fw / (b.x1 - b.x0 + 16), fh / (b.y1 - b.y0 + 8));
    const z = this.clampZ(fit > Math.ceil(fit) * 0.9 ? Math.ceil(fit) : Math.floor(fit));
    const target = { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2, z };
    this.home = target;
    this.arrangeSky();
    this.goal = animate ? target : null; // a jump drops any glide still under way
    if (!animate) this.cam = target;
    this.userMoved = false;
    this.dirty = true;
  }

  /** Glide to a plot; `scale` is CSS pixels per art pixel. */
  focusOn(date: string, scale = 4, animate = true) {
    this.mode = { kind: 'focus', date, scale };
    this.userMoved = false;
    const p = this.world?.plots.find(q => q.date === date);
    if (!p) return;
    const c = tileCenter(p.i, p.j);
    let z = this.clampZ(Math.round(scale * this.dpr));
    let target = { x: c.x, y: c.y - 16, z };
    if (this.world?.id === 'grove' && this.W) {
      // the grove is the whole scene: fit all of it (cliff included) into the
      // frame left between the title and the timer, never bigger than asked
      const b = this.world.bounds;
      const fw = this.W - this.inset.l - this.inset.r;
      const fh = this.H - this.inset.t - this.inset.b;
      z = this.clampZ(Math.min(z, Math.floor(Math.min(fw / (b.x1 - b.x0 + 8), fh / (b.y1 - b.y0 + 8)))));
      target = { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2, z };
      this.home = target;
      this.arrangeSky();
      // the grove's sky spans the screen, not the little grove
      this.seedClouds();
    }
    const glide = animate && !this.still;
    this.goal = glide ? target : null;
    if (!glide) this.cam = target;
    this.dirty = true;
  }

  /** Glide to a tile at `scale` CSS px per art px (build mode starts at the cabin). */
  lookAt(i: number, j: number, scale = 4) {
    const c = tileCenter(i, j);
    this.goal = { x: c.x, y: c.y - 8, z: this.clampZ(Math.round(scale * this.dpr)) };
    this.userMoved = true;
    this.dirty = true;
  }

  zoomBy(step: number, at?: { x: number; y: number }) {
    const z0 = this.cam.z;
    // about a fifth bigger or smaller per step, and never less than one device pixel
    const z1 = this.clampZ(step > 0 ? Math.max(z0 + 1, Math.round(z0 * 1.2)) : Math.min(z0 - 1, Math.round(z0 / 1.2)));
    if (z1 === z0) return;
    const cx = (this.W + this.inset.l - this.inset.r) / 2;
    const cy = (this.H + this.inset.t - this.inset.b) / 2;
    const ax = at?.x ?? cx;
    const ay = at?.y ?? cy;
    // keep the art pixel under the cursor fixed
    const wx = this.cam.x + (ax - cx) / z0;
    const wy = this.cam.y + (ay - cy) / z0;
    this.cam = { z: z1, x: wx - (ax - cx) / z1, y: wy - (ay - cy) / z1 };
    this.goal = null;
    this.userMoved = true;
    this.clampCam();
    this.dirty = true;
  }

  /** Battery under a fifth and not charging: draw less often. */
  private lowPower = false;
  private watchingBattery = false;

  private watchBattery() {
    if (this.watchingBattery) return;
    this.watchingBattery = true;
    type Battery = EventTarget & { level: number; charging: boolean };
    const nav = navigator as Navigator & { getBattery?: () => Promise<Battery> };
    nav
      .getBattery?.()
      .then(b => {
        const update = () => (this.lowPower = !b.charging && b.level <= 0.2);
        update();
        b.addEventListener('levelchange', update);
        b.addEventListener('chargingchange', update);
        this.cleanup.push(() => {
          b.removeEventListener('levelchange', update);
          b.removeEventListener('chargingchange', update);
        });
      })
      .catch(() => undefined);
  }

  /**
   * Milliseconds between frames. ~30 fps is plenty for pixel art; while you
   * focus the island is only a backdrop (~20 fps), and on a low battery ~15.
   * Input still draws at once (dirty), and a hidden tab draws nothing at all,
   * since the browser stops animation frames there.
   */
  private frameBudget() {
    return Math.max(this.liveDate ? 50 : 32, this.lowPower ? 66 : 32);
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.watchBattery();
    this.last = performance.now();
    const loop = (t: number) => {
      if (!this.running) return;
      this.raf = requestAnimationFrame(loop);
      const dt = t - this.last;
      if (dt < this.frameBudget() && !this.dirty) return;
      this.last = t;
      this.tick(Math.min(dt, 100) / 1000, t / 1000);
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  destroy() {
    this.stop();
    this.cleanup.forEach(f => f());
    this.cache.clear();
  }

  // ── simulation ─────────────────────────────────────────────────────────────
  private clampZ(z: number) {
    // still whole device pixels: a dense phone screen can show the island at half size
    const min = Math.max(1, Math.ceil(this.dpr / 2));
    return Math.max(min, Math.min(Math.round(9 * this.dpr), z));
  }

  private clampCam() {
    if (!this.world) return;
    const b = this.world.bounds;
    this.cam.x = Math.max(b.x0, Math.min(b.x1, this.cam.x));
    this.cam.y = Math.max(b.y0, Math.min(b.y1, this.cam.y));
  }

  /** Keep scenery from hiding behind HUD panels. */
  setAvoid(boxes: Avoid[]) {
    this.avoid = boxes;
    this.arrangeSky();
  }

  /**
   * Spread the other islands over the empty sky of the home view: clear of your
   * island, the panels and each other, far ones higher up. Small screens
   * simply fit fewer. Same screen, same sky: nothing here is random.
   */
  private arrangeSky() {
    const w = this.world;
    const home = this.home;
    if (!w || !home || !this.W || w.sky === undefined) {
      this.islets = [];
      this.isletsKey = '';
      return;
    }
    const read = w.sky;
    const key = [w.id, w.seed, read, this.W, this.H, home.x, home.y, home.z, JSON.stringify(this.inset), JSON.stringify(this.avoid)].join('|');
    if (key === this.isletsKey) return;
    this.isletsKey = key;
    this.dirty = true;

    // laid out at the sky's zoom; your island keeps its real size on screen
    const z = this.skyZ(home.z);
    const big = home.z / z;
    const d = this.dpr;
    const ox = home.x - (this.W + this.inset.l - this.inset.r) / 2 / z;
    const oy = home.y - (this.H + this.inset.t - this.inset.b) / 2 / z;
    const left = ox + this.inset.l / z;
    const right = ox + (this.W - this.inset.r) / z;
    const bottom = oy + (this.H - this.inset.b) / z;
    const boxes = this.avoid.map(a => {
      const x = ox + ((a.x < 0 ? this.W + a.x * d : a.x * d) / z);
      const y = oy + ((a.y < 0 ? this.H + a.y * d : a.y * d) / z);
      return { x0: x, y0: y, x1: x + (a.w * d) / z, y1: y + (a.h * d) / z };
    });
    // your island is a circle of tiles: twice as wide as it is tall on screen
    const rx = ((w.bounds.x1 - w.bounds.x0) / 2) * big;
    const ry = rx / 2;
    // the grove is framed on its middle; your island sits on the origin
    const mid = w.id === 'grove' ? home : { x: 0, y: 0 };

    const placed: Islet[] = [];
    // a session is for focusing: a calm sky, with only a few small, far-off ones
    const specs = w.id === 'grove' ? ISLETS.filter(s => (s.tier === 'mid' && s.r < 1) || (s.tier === 'speck' && s.r < 3)) : ISLETS;
    specs.forEach((spec, n) => {
      const life = lifeOf(spec, read);
      // sized as it will be when whole, so it wakes exactly where it slept
      const { w: bw, h } = isletSize(spec);
      const hw = bw / 2;
      const near = spec.tier === 'near';
      const distant = spec.tier === 'far' || spec.tier === 'speck';
      let best: Islet | null = null;
      let top = -Infinity;
      for (let k = 0; k < 140; k++) {
        // near ones may run off the sides and the bottom; the rest stay in view
        const x = near ? left - hw * 0.35 + hash2(k, n, 71) * (right - left + hw * 0.7) : left + hw * 0.8 + hash2(k, n, 71) * (right - left - hw * 1.6);
        const y = oy + h + 4 + hash2(n, k, 72) * (bottom - oy - h * (near ? 0.72 : 1.05));
        const cy = y - h / 2;
        // trees stand above your island's rim and rock hangs below it; distant
        // ones may be half hidden behind it
        const ex = (x - mid.x) / (rx + hw * (distant ? 0.2 : 1) + (distant ? 0 : 8));
        const ey = (cy - mid.y - 4) / (ry + (h / 2) * (distant ? 0.5 : 1) + 24);
        if (ex * ex + ey * ey < 1) continue;
        const hit = (b: { x0: number; y0: number; x1: number; y1: number }, pad: number) => x + hw + pad > b.x0 && x - hw - pad < b.x1 && y + pad > b.y0 && y - h - pad < b.y1;
        if (boxes.some(b => hit(b, near ? -16 : 4))) continue;
        // the same distance never touches; a nearer one may cover part of a further one
        if (placed.some(p => hit({ x0: p.x - p.w / 2, y0: p.y - p.h, x1: p.x + p.w / 2, y1: p.y }, p.spec.tier === spec.tier ? 12 : -hw * 0.6))) continue;
        // keep to your own kind's gaps; near ones low and at the edges, far ones high
        const gap = Math.min(...placed.map(p => Math.hypot(p.x - x, (p.y - p.h / 2 - cy) * 1.6) * (p.spec.tier === spec.tier ? 1 : 1.5)), 320);
        const up = (bottom - y) / Math.max(1, bottom - oy);
        const side = Math.abs((2 * (x - left)) / Math.max(1, right - left) - 1);
        const score = gap + (near ? (1 - up) * 160 + side * 120 : distant ? up * 150 : 0);
        if (score > top) {
          top = score;
          best = { spec, life, x: Math.round(x), y: Math.round(y), w: bw, h };
        }
      }
      if (best) placed.push(best);
    });
    this.islets = placed.sort((a, b) => TIERS[b.spec.tier].haze - TIERS[a.spec.tier].haze);
  }

  private isletCache = new Map<string, IsletArt & { cv: HTMLCanvasElement; born: number }>();
  private isletQueue: [IsletSpec, number][] = [];
  private isletIdle = 0;
  /**
   * An islet's canvas, or null while it is still being painted: the first time,
   * each one is drawn in a quiet moment, one at a time, and fades in.
   */
  private isletArt(spec: IsletSpec, life: number) {
    const key = `${this.night ? 'n' : 'd'}:${spec.id}:${life}`;
    let a = this.isletCache.get(key);
    if (a) return a;
    const art = isletReady(spec, life);
    if (art) {
      a = { ...art, cv: bufToCanvas(art.buf, this.night, TIERS[spec.tier].haze), born: this.now };
      this.isletCache.set(key, a);
      return a;
    }
    if (!this.isletQueue.some(q => q[0] === spec && q[1] === life)) this.isletQueue.push([spec, life]);
    this.paintSoon();
    return null;
  }

  private paintSoon() {
    if (this.isletIdle || !this.isletQueue.length) return;
    const idle = (window as Window & { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
    const next = () => {
      this.isletIdle = 0;
      const job = this.isletQueue.shift();
      if (!job || !this.running) return;
      paintIslet(...job);
      this.dirty = true;
      this.paintSoon();
    };
    this.isletIdle = idle ? idle(next, { timeout: 300 }) : window.setTimeout(next, 16);
  }

  /** Parallax: slide a background layer a little against the pointer. */
  private shift(sway: number, tx: number, ty: number): [number, number] {
    return [tx - Math.round(this.look.x * sway * this.dpr), ty - Math.round(this.look.y * sway * 0.6 * this.dpr)];
  }

  private drawIslets(t: number, tx0: number, ty0: number) {
    const home = this.home;
    if (!home) return;
    const z = this.skyZ();
    const pal = this.night ? PAL_NIGHT : PAL_DAY;
    for (const s of this.islets) {
      const a = this.isletArt(s.spec, s.life);
      if (!a) continue;
      // new ones rise into view rather than pop
      const fade = this.still ? 1 : Math.min(1, (t - a.born) / 0.8);
      if (fade < 1) this.dirty = true;
      this.ctx.globalAlpha = fade;
      const { lag, sway, haze, shrink } = TIERS[s.spec.tier];
      const [tx, ty] = this.shift(sway, tx0, ty0);
      const ph = s.spec.seed;
      const bob = this.still ? 0 : Math.round((Math.sin(t * 0.45 + ph) * (1 + s.life)) / shrink);
      // dead, it sits low in its cloud; awake, it has lifted clear
      const sink = Math.round(((1 - s.life) * 8) / shrink);
      const cx = s.x + (this.cam.x - home.x) * lag;
      const by = s.y + (this.cam.y - home.y) * lag;
      if ((cx + s.w) * z + tx < 0 || (cx - s.w) * z + tx > this.W) continue;
      const x = Math.round(cx - a.ax);
      const y = Math.round(by - a.buf.h + sink + bob);
      this.blit(a, x, y, tx, ty, z);
      if (s.spec.signal && a.lamp && s.life > 0) {
        // two blinks, then a wait: an answer to your lanterns
        const beat = this.still ? 0 : (t + ph * 0.37) % 5;
        if (beat < 0.3 || (beat > 0.6 && beat < 0.9)) {
          const lx = (x + a.lamp.x) * z + tx;
          const ly = (y + a.lamp.y) * z + ty;
          this.ctx.fillStyle = pal[C.LIMEL];
          this.ctx.fillRect(lx - 3 * z, ly, 7 * z, z);
          this.ctx.fillRect(lx, ly - 3 * z, z, 7 * z);
          this.ctx.fillRect(lx - z, ly - z, 3 * z, 3 * z);
          this.ctx.fillStyle = pal[C.WHITE];
          this.ctx.fillRect(lx, ly, z, z);
        }
      }
      if (s.life < 1) {
        const w = Math.round(s.w * (1.2 - s.life * 0.45));
        const key = `${this.night ? 'n' : 'd'}:bank:${s.spec.id}:${w}`;
        let bank = this.isletCache.get(key);
        if (!bank) {
          const buf = drawBank(w, ph, shrink);
          bank = { buf, cv: bufToCanvas(buf, this.night, haze * 0.85), ax: 0, lamp: null, born: 0 };
          this.isletCache.set(key, bank);
        }
        const drift = this.still ? 0 : Math.round((Math.sin(t * 0.2 + ph) * 2) / shrink);
        this.ctx.globalAlpha = fade;
        this.blit(bank, Math.round(cx - w / 2 + drift), Math.round(by - bank.buf.h + 2 + (s.life * 14 - (s.spec.tier === 'near' ? 10 : 0)) / shrink), tx, ty, z);
      }
    }
    this.ctx.globalAlpha = 1;
  }

  private seedClouds() {
    if (!this.world) return;
    const b = this.skyBounds();
    // a far layer (small, shaded, slow, half see-through) and a near layer
    this.clouds = Array.from({ length: 7 }, (_, k) => {
      const far = k < 3;
      return {
        x: b.x0 - 60 + hash2(k, 1, 7) * (b.x1 - b.x0 + 120),
        y: b.y0 - 30 + hash2(k, 2, 7) * (b.y1 - b.y0 + 40),
        speed: far ? 1 + hash2(k, 3, 7) * 1.5 : 2.5 + hash2(k, 3, 7) * 3,
        seed: k + 1,
        big: !far && k % 2 === 0,
        far,
      };
    });
  }

  private burst(p: Plot) {
    const c = tileCenter(p.i, p.j);
    for (let k = 0; k < 26; k++) {
      const a = Math.random() * Math.PI * 2;
      const s = 10 + Math.random() * 30;
      this.particles.push({ x: c.x, y: c.y - 10, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 30, life: 0, max: 0.7 + Math.random() * 0.6, color: k % 3 ? C.LIMEL : C.WHITE });
    }
  }

  /** A handful of leaves flicked out of the crown — one growth step. */
  private leaves(p: Plot) {
    const d = this.world ? drawables(this.world).find(i => i.plot?.date === p.date) : null;
    if (!d) return;
    const h = 8 + (p.growth ?? p.stage) * 7;
    for (let k = 0; k < 7; k++) {
      this.particles.push({
        x: d.x + (Math.random() - 0.5) * 10,
        y: d.y - h * (0.5 + Math.random() * 0.5),
        vx: (Math.random() - 0.5) * 26,
        vy: -12 - Math.random() * 16,
        life: 0,
        max: 0.9 + Math.random() * 0.4,
        color: k % 2 ? C.LIME : C.LIMEL,
      });
    }
  }

  private updateMio(dt: number, t: number) {
    const m = this.mio;
    if (!m || !this.world) return;
    if (t < m.cheerUntil) {
      m.pose = 'cheer';
      return;
    }
    if (m.mode === 'island' && !this.nav) {
      // the island changed: carry on if the way is still open, else think again
      this.nav = new Walk(this.world);
      const way = [m, ...m.path];
      if (!this.nav.canStand(m)) m.path = [this.nav.nearestFree(m)];
      else if (way.some((p, k) => k > 0 && !this.nav!.isClear(way[k - 1], p))) m.path = [];
      else if (m.path.length) m.pose = 'walk';
      if (!m.path.length) m.water = null;
    }
    if (m.path.length) {
      let step = 15 * dt;
      while (step > 0 && m.path.length) {
        const dx = m.path[0].x - m.x;
        const dy = m.path[0].y - m.y;
        const dist = Math.hypot(dx, dy);
        if (Math.abs(dx) > 0.3) m.facing = dx > 0 ? 1 : -1;
        if (dist > step) {
          m.x += (dx / dist) * step;
          m.y += (dy / dist) * step;
        } else {
          m.x = m.path[0].x;
          m.y = m.path[0].y;
          m.path.shift();
        }
        step -= dist;
      }
      m.pose = 'walk';
      // there: water straight away, or look around for a while
      if (!m.path.length && m.mode === 'island') m.until = m.water ? t : t + 2 + Math.random() * 4;
      return;
    }
    if (m.pose === 'walk') m.pose = 'idle';
    if (m.mode === 'grove') {
      m.facing = 1;
      if (t > m.until) {
        // tend the tree: a few seconds of watering, then a quiet moment
        m.pose = m.pose === 'water' ? 'idle' : 'water';
        m.until = t + (m.pose === 'water' ? 3.2 : 5 + Math.random() * 4);
      }
      if (m.pose === 'water' && Math.random() < dt * 10) this.droplet(m);
      return;
    }
    // island life
    const nav = this.nav!;
    if (this.night) {
      if (m.asleep) m.pose = 'sit';
      else {
        // home by the cabin, then sleep (or right here, if she's been fenced in)
        const c = tileCenter(1, 0);
        m.path = nav.route(m, nav.nearestFree({ x: c.x, y: c.y + 2 })) ?? [];
        m.water = null;
        m.asleep = true;
      }
      return;
    }
    m.asleep = false;
    if (m.pose === 'water' && t < m.until && Math.random() < dt * 10) this.droplet(m);
    if (t < m.until) return;
    if (m.water && m.pose !== 'water') {
      m.pose = 'water';
      m.facing = m.water.facing;
      m.aim = m.water.aim;
      m.until = t + 3;
      return;
    }
    if (m.pose === 'water') {
      // done: a breath before the next errand
      m.pose = 'idle';
      m.water = null;
      m.until = t + 1.5 + Math.random() * 2;
      return;
    }
    m.pose = 'idle';
    const trip = nav.trip(m);
    m.path = trip?.path ?? [];
    m.water = trip?.water ?? null;
    if (!trip) m.until = t + 4;
  }

  /**
   * One drop from the can's spout (10px ahead of her feet, 5px up) on a
   * ballistic arc that lands on the plant's base, then a tiny splash.
   */
  private droplet(m: Mio) {
    const sx = m.x + m.facing * 10;
    const sy = m.y - 5;
    const a = m.aim ?? { x: sx + m.facing * 4, y: m.y };
    const ax = a.x + (Math.random() - 0.5) * 3;
    const ay = a.y + (Math.random() - 0.5) * 1.5;
    const T = 0.3 + Math.random() * 0.12; // flight time
    const g = 40; // matches the particle gravity
    const color = Math.random() > 0.4 ? C.COBL : C.WHITE;
    this.particles.push({ x: sx, y: sy, vx: (ax - sx) / T, vy: (ay - sy - 0.5 * g * T * T) / T, life: 0, max: T, color });
    // the splash, timed to start as the drop lands
    for (const dir of [-1, 1])
      this.particles.push({ x: ax, y: ay, vx: dir * 10, vy: -12, life: -T, max: 0.18, color: C.WHITE });
  }

  private tick(dt: number, t: number) {
    this.now = t;
    const animated = !this.still;
    if (animated) this.updateMio(dt, t);
    const ease = 1 - Math.pow(0.02, dt);
    this.look.x += (this.look.tx - this.look.x) * ease;
    this.look.y += (this.look.ty - this.look.y) * ease;
    if (this.vfx?.busy) this.vfx.update(dt);
    if (this.goal) {
      const k = 1 - Math.pow(0.0015, dt);
      this.cam.x += (this.goal.x - this.cam.x) * k;
      this.cam.y += (this.goal.y - this.cam.y) * k;
      if (this.cam.z !== this.goal.z) this.cam.z += Math.sign(this.goal.z - this.cam.z);
      if (Math.abs(this.goal.x - this.cam.x) < 0.3 && Math.abs(this.goal.y - this.cam.y) < 0.3 && this.cam.z === this.goal.z) {
        this.cam = { ...this.goal };
        this.goal = null;
      }
    }
    if (animated && this.world) {
      const b = this.skyBounds();
      for (const c of this.clouds) {
        c.x += c.speed * dt;
        if (c.x > b.x1 + 80) c.x = b.x0 - 140;
      }
      if (this.liveDate) {
        this.liveTimer -= dt;
        if (this.liveTimer <= 0) {
          this.liveTimer = 0.35;
          const p = this.world.plots.find(q => q.date === this.liveDate);
          if (p) {
            const c = tileCenter(p.i, p.j);
            this.particles.push({ x: c.x + (Math.random() - 0.5) * 18, y: c.y + 2, vx: (Math.random() - 0.5) * 4, vy: -10 - Math.random() * 10, life: 0, max: 1.6, color: Math.random() > 0.5 ? C.LIMEL : C.WHITE });
          }
        }
      }
    }
    for (const p of this.particles) {
      p.life += dt;
      if (p.life < 0) continue; // scheduled, not born yet
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 40 * dt * (p.max < 1.5 ? 1 : 0.05);
    }
    this.particles = this.particles.filter(p => p.life < p.max);
    this.draw(t);
    this.dirty = false;
  }

  // ── drawing ────────────────────────────────────────────────────────────────
  private sprite(key: string, make: () => Buf) {
    const k = (this.night ? 'n:' : 'd:') + key;
    let s = this.cache.get(k);
    if (!s) {
      s = makeSprite(make(), this.night);
      this.cache.set(k, s);
    }
    return s;
  }

  private treeSprite(p: Plot, sway: -1 | 0 | 1) {
    const g = quantizeGrowth(p.growth ?? p.stage);
    const base = `t:${p.species}:${g}:${p.glow}:${p.withered ? 1 : 0}:${p.fallow ? 1 : 0}:${p.seed}`;
    const make = () => drawTree({ species: p.species, stage: p.stage, glow: p.glow, withered: p.withered, fallow: p.fallow, seed: p.seed, growth: g });
    if (!sway) return this.sprite(base, make);
    return this.sprite(`${base}:${sway}`, () => swayFrame(this.sprite(base, make).buf, sway));
  }

  /**
   * The sky's own zoom. A session looks at the grove close up, but its sky
   * stays as far away as on the island page: the grid, the clouds and the
   * islands keep their usual size instead of blowing up with the camera.
   */
  private skyZ(z = this.cam.z) {
    return this.world?.id === 'grove' ? Math.min(z, Math.max(1, Math.round(2 * this.dpr))) : z;
  }

  /** The part of the sky the clouds drift across, in sky units. */
  private skyBounds() {
    const w = this.world!;
    if (w.id !== 'grove' || !this.home || !this.W) return w.bounds;
    const z = this.skyZ(this.home.z);
    const hw = this.W / 2 / z;
    const hh = this.H / 2 / z;
    return { x0: this.home.x - hw + 60, y0: this.home.y - hh + 30, x1: this.home.x + hw - 40, y1: this.home.y + hh - 60 };
  }

  private origin(t: number) {
    const bob = this.still ? 0 : Math.round(Math.sin(t * 0.8) * 1);
    const cx = (this.W + this.inset.l - this.inset.r) / 2;
    const cy = (this.H + this.inset.t - this.inset.b) / 2;
    return { tx: Math.round(cx - this.cam.x * this.cam.z), ty: Math.round(cy - this.cam.y * this.cam.z), bob };
  }

  private blit(s: { cv: HTMLCanvasElement }, x: number, y: number, tx: number, ty: number, z = this.cam.z) {
    this.ctx.drawImage(s.cv, Math.round(x) * z + tx, Math.round(y) * z + ty, s.cv.width * z, s.cv.height * z);
  }

  private draw(t: number) {
    const { ctx, W, H } = this;
    if (!W || !H) return;
    const z = this.cam.z;
    const pal = this.night ? PAL_NIGHT : PAL_DAY;
    ctx.imageSmoothingEnabled = false;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = pal[C.SKY];
    ctx.fillRect(0, 0, W, H);

    const zs = this.skyZ();
    // Background grid with parallax, like graph paper behind the poster.
    const cell = 24 * zs;
    const gx = (((Math.round(W / 2 - this.cam.x * zs * 0.5)) % cell) + cell) % cell;
    const gy = (((Math.round(H / 2 - this.cam.y * zs * 0.5)) % cell) + cell) % cell;
    ctx.fillStyle = pal[C.GRID];
    const lw = Math.max(1, Math.round(zs / 3));
    for (let x = gx; x < W; x += cell) ctx.fillRect(x, 0, lw, H);
    for (let y = gy; y < H; y += cell) ctx.fillRect(0, y, W, lw);

    if (this.night) {
      // stars that twinkle in place
      ctx.fillStyle = pal[C.WHITE];
      for (let k = 0; k < 60; k++) {
        const sx = hash2(k, 1, 3) * W;
        const sy = hash2(k, 2, 3) * H * 0.8;
        if (Math.sin(t * (1 + hash2(k, 3, 3) * 2) + k) > 0.2) ctx.fillRect(Math.round(sx), Math.round(sy), zs, zs);
      }
    }

    const { tx, ty, bob } = this.origin(t);
    // the sky's origin: the same centre, at the sky's zoom
    const stx = Math.round(tx + this.cam.x * (z - zs));
    const sty = Math.round(ty + this.cam.y * (z - zs));
    // clouds behind the island (slight parallax)
    let sky = false;
    for (const c of this.clouds) {
      if (!c.far && !sky) {
        this.drawIslets(t, stx, sty); // between the far clouds and the near ones
        sky = true;
      }
      const s = this.sprite(`cloud:${c.seed}:${c.big}:${c.far}`, () => drawCloud(c.seed, c.big, c.far));
      const px = c.x + (this.cam.x - c.x) * (c.far ? 0.3 : 0.15);
      const [sx, sy] = this.shift(c.far ? 2.5 : 11, stx, sty);
      if (c.far) ctx.globalAlpha = 0.8;
      this.blit(s, px, c.y, sx, sy, zs);
      ctx.globalAlpha = 1;
    }
    if (!this.world || !this.ground) return;

    const oy = ty + bob * z;
    const drawFx = (layer: 'back' | 'front') => {
      const v = this.vfx;
      const cv = v?.busy ? v.render(layer) : null;
      if (v && cv) ctx.drawImage(cv, v.x0 * z + tx, v.y0 * z + oy, cv.width * z, cv.height * z);
    };
    drawFx('back');
    const g = this.ground;
    ctx.drawImage(g.cv, g.ox * z + tx, g.oy * z + oy, g.cv.width * z, g.cv.height * z);

    // tile highlights (under the objects)
    const ring = (p: Plot, color: number) => {
      const c = tileCenter(p.i, p.j);
      const s = this.sprite(`diamond:${color}`, () => diamond(color));
      this.blit(s, c.x - 16, c.y - 8, tx, oy);
    };
    // today's plot glows: a light tile under a white edge, breathing slowly,
    // so it stands out from the grass without a hard frame
    const todayPlot = this.world.plots.find(p => p.today);
    if (todayPlot && this.world.id !== 'grove') {
      const c = tileCenter(todayPlot.i, todayPlot.j);
      const s = this.sprite('diamond:today', () => diamond(C.WHITE, C.LIMEL));
      ctx.globalAlpha = this.still ? 0.6 : 0.45 + 0.25 * Math.sin(t * 2.4);
      this.blit(s, c.x - 16, c.y - 8, tx, oy);
      ctx.globalAlpha = 1;
    }
    // build mode: a faint grid over the land you can build on
    if (this.editor) {
      const g = this.sprite('diamond:grid', () => diamond(C.WHITE));
      ctx.globalAlpha = 0.22;
      for (const k of this.world.tiles.keys()) {
        const [i, j] = k.split(',').map(Number);
        const c = tileCenter(i, j);
        this.blit(g, c.x - 16, c.y - 8, tx, oy);
      }
      ctx.globalAlpha = 1;
    }
    const hoverPlot = this.editor ? null : this.hover?.plot;
    if (hoverPlot) ring(hoverPlot, C.WHITE);
    const sel = this.selected ? this.world.plots.find(p => p.date === this.selected) : null;
    if (sel) ring(sel, C.INK);

    // objects, back to front (Mio slots in by depth)
    let mioDrawn = !this.mio;
    for (const d of this.items) {
      if (!mioDrawn && (d.depth ?? d.y) > this.mio!.y) {
        this.drawMio(t, tx, oy);
        mioDrawn = true;
      }
      const carried = this.isCarried(d);
      if (carried) ctx.globalAlpha = 0.3; // the original stays, faded, until it lands
      if (d.kind === 'tree' && d.plot) {
        const p = d.plot;
        let sway: -1 | 0 | 1 = 0;
        if (!this.still && !p.withered && !p.fallow && p.stage >= 2) {
          const ph = (hash2(p.i, p.j, 5) * 4) | 0;
          const f = (Math.floor(t / 0.9) + ph) % 4;
          sway = f === 1 ? 1 : f === 3 ? -1 : 0;
        }
        const s = this.treeSprite(p, sway);
        const popAge = t - (this.pops.get(p.date) ?? -9);
        const lift = popAge < 0.09 ? 2 : popAge < 0.18 ? 1 : 0;
        this.blit(s, d.x - s.buf.ax, d.y - s.buf.ay - lift, tx, oy);
        if (p.glow >= 3 && p.stage >= 2 && !p.withered && !this.still) this.drawSparkles(p, s, d, t, tx, oy);
      } else if (d.prop) {
        const pr = d.prop;
        const s = this.sprite(`p:${pr.kind}:${pr.seed}`, () => propSprite(pr));
        this.blit(s, d.x - s.buf.ax, d.y - s.buf.ay, tx, oy);
        if (pr.kind === 'flowers' && !this.still && hash2(pr.i, pr.j, 9) < 0.3) {
          const k = hash2(pr.i, pr.j, 10) * 10;
          const fx = d.x + Math.sin(t * 0.9 + k) * 9;
          const fy = d.y - 8 + Math.sin(t * 1.7 + k) * 4;
          const bf = this.sprite(`bf:${Math.floor(t * 6) % 2}`, () => drawButterfly((Math.floor(t * 6) % 2) as 0 | 1));
          this.blit(bf, fx, fy, tx, oy);
        }
      }
      if (carried) ctx.globalAlpha = 1;
    }

    if (!mioDrawn) this.drawMio(t, tx, oy);

    // stage-up rings spreading over the ground
    this.rings = this.rings.filter(r => t - r.t0 < 0.8);
    ctx.fillStyle = pal[C.WHITE];
    for (const r of this.rings) {
      const rad = 6 + (t - r.t0) * 70;
      const n = Math.round(rad * 1.4);
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2;
        ctx.fillRect(Math.round(r.x + Math.cos(a) * rad) * z + tx, Math.round(r.y + Math.sin(a) * rad * 0.5) * z + oy, z, z);
      }
    }

    // While a session runs, today's tree is the hero: never hidden behind others.
    if (this.liveDate) {
      const d = this.items.find(i => i.plot?.date === this.liveDate);
      if (d?.plot) {
        const s = this.treeSprite(d.plot, 0);
        this.blit(s, d.x - s.buf.ax, d.y - s.buf.ay, tx, oy);
      }
    }

    // build mode: the carried thing, floating over the tile it would land on
    if (this.editor?.carry && this.ghost) this.drawGhost(this.editor.carry, this.ghost, tx, oy, t);

    // today's marker
    const today = this.world.id === 'grove' ? null : this.world.plots.find(p => p.today);
    if (today) {
      const d = this.items.find(i => i.plot === today)!;
      const s = this.treeSprite(today, 0);
      const m = this.sprite('marker', drawMarker);
      // never smaller than 3 CSS px per art pixel, so it reads on the whole-island view too
      const k = Math.max(z, Math.round(3 * this.dpr));
      const bob = this.still ? 0 : Math.round(Math.abs(Math.sin(t * 3)) * 3) * k;
      const px = Math.round(d.x) * z + tx; // the tree's anchor on screen
      const py = (Math.round(d.y - s.buf.ay + s.top) - 2) * z + oy; // just above its crown
      ctx.drawImage(m.cv, px - m.buf.ax * k, py - m.buf.ay * k - bob, m.cv.width * k, m.cv.height * k);
    }

    // particles
    for (const p of this.particles) {
      if (p.life < 0) continue;
      ctx.fillStyle = pal[p.color];
      ctx.fillRect(Math.round(p.x) * z + tx, Math.round(p.y) * z + oy, z, z);
    }
    drawFx('front');

    // fireflies at night
    if (this.night && !this.still) {
      ctx.fillStyle = pal[C.LIMEL];
      const b = this.world.bounds;
      for (let k = 0; k < 14; k++) {
        if (Math.sin(t * 2 + k * 1.7) < 0) continue;
        const fx = b.x0 + hash2(k, 4, 1) * (b.x1 - b.x0) + Math.sin(t * 0.5 + k) * 10;
        const fy = b.y0 + 30 + hash2(k, 5, 1) * (b.y1 - b.y0 - 40) + Math.cos(t * 0.7 + k) * 6;
        ctx.fillRect(Math.round(fx) * z + tx, Math.round(fy) * z + oy, z, z);
      }
    }
  }

  private drawGhost(c: Carry, at: { i: number; j: number }, tx: number, oy: number, t: number) {
    const ctx = this.ctx;
    const ok = this.editor!.canPlace(at.i, at.j);
    const tc = tileCenter(at.i, at.j);
    const tileS = this.sprite(`diamond:ghost:${ok}`, () => diamond(ok ? C.WHITE : C.INK, ok ? C.LIMEL : C.ROSE));
    ctx.globalAlpha = 0.7;
    this.blit(tileS, tc.x - 16, tc.y - 8, tx, oy);
    ctx.globalAlpha = ok ? 0.9 : 0.55;
    const lift = this.still ? 0 : Math.round(Math.abs(Math.sin(t * 4)) * 2) + 1; // held just off the ground
    if (c.kind === 'tree') {
      const p = this.world!.plots.find(q => q.date === c.date);
      if (p) {
        const s = this.treeSprite(p, 0);
        this.blit(s, tc.x - s.buf.ax, tc.y - s.buf.ay - lift, tx, oy);
      }
    } else {
      const kind = ITEM_PROP[c.item];
      if (kind) {
        const pr: Prop = { kind, i: at.i, j: at.j, seed: kind === 'fence' ? 0 : 1, dx: 0, dy: 0 };
        const s = this.sprite(`p:${kind}:${pr.seed}`, () => propSprite(pr));
        this.blit(s, tc.x - s.buf.ax, tc.y - s.buf.ay - lift, tx, oy);
      } else {
        // a paving stone or a patch of water
        const s = this.sprite(`diamond:tile:${c.item}`, () => diamond(c.item === 'pond' ? C.COBD : C.PAPER3, c.item === 'pond' ? C.COB : C.PAPER2));
        this.blit(s, tc.x - 16, tc.y - 8 - lift, tx, oy);
      }
    }
    ctx.globalAlpha = 1;
  }

  private mioSprite(t: number) {
    const m = this.mio!;
    const walking = m.pose === 'walk';
    const frame = ((walking ? Math.floor(t * 5) : m.pose === 'cheer' ? Math.floor(t * 6) : m.pose === 'sit' ? Math.floor(t * 0.7) : Math.floor(t * 1.6)) % 2) as 0 | 1;
    const key = `mio:${m.pose}:${frame}:${m.facing}`;
    return this.sprite(key, () => (m.facing < 0 ? flipX(drawMio(m.pose, frame)) : drawMio(m.pose, frame)));
  }

  private drawMio(t: number, tx: number, oy: number) {
    const m = this.mio!;
    const s = this.mioSprite(t);
    const jump = m.pose === 'cheer' ? Math.round(Math.abs(Math.sin(t * 9)) * 3) : 0;
    this.blit(s, m.x - s.buf.ax, m.y - s.buf.ay - jump, tx, oy);
    if (m.pose === 'sit' && !this.still) {
      // z z z
      const ph = (t * 0.8) % 1;
      this.ctx.fillStyle = (this.night ? PAL_NIGHT : PAL_DAY)[C.PAPER];
      const zx = m.x + 5 + ph * 4;
      const zy = m.y - 22 - ph * 8;
      for (const [a, b] of [[0, 0], [1, 0], [2, 0], [1, 1], [0, 2], [1, 2], [2, 2]]) this.ctx.fillRect(Math.round(zx + a) * this.cam.z + tx, Math.round(zy + b) * this.cam.z + oy, this.cam.z, this.cam.z);
    }
    if (this.mioAlert) {
      const b = this.sprite('alert', () => {
        const a = new Buf(7, 10);
        a.pattern(['aaaaa', 'abbba', 'abiba', 'abiba', 'abbba', 'abiba', 'aaaaa', '.aa..', '.a...'], 1, 0, { a: C.INK, b: C.LIME, i: C.INK });
        return a;
      });
      const bob = this.still ? 0 : Math.round(Math.sin(t * 5));
      this.blit(b, m.x - 3, m.y - 34 + bob - jump, tx, oy);
    }
  }

  private drawSparkles(p: Plot, s: Sprite, d: Drawable, t: number, tx: number, oy: number) {
    const key = p.date;
    let list = this.sparkles.get(key);
    if (!list) {
      list = [0, 1].map(k => ({ x: 0, y: 0, t0: t + k * 0.6 - 2 }));
      this.sparkles.set(key, list);
    }
    for (const sp of list) {
      if (t - sp.t0 > 1.2) {
        sp.t0 = t + Math.random() * 0.8;
        sp.x = 8 + Math.random() * (s.buf.w - 16);
        sp.y = s.top + Math.random() * Math.max(4, s.buf.ay - s.top - 14);
      }
      const age = t - sp.t0;
      if (age < 0) continue;
      const f = age < 0.3 ? 0 : age < 0.6 ? 1 : age < 0.9 ? 2 : 0;
      const k = this.sprite(`spark:${f}`, () => drawSparkle(f));
      this.blit(k, d.x - s.buf.ax + sp.x - 3, d.y - s.buf.ay + sp.y - 3, tx, oy);
    }
  }

  // ── input ──────────────────────────────────────────────────────────────────
  private toArt(clientX: number, clientY: number) {
    const r = this.canvas.getBoundingClientRect();
    const sx = (clientX - r.left) * this.dpr;
    const sy = (clientY - r.top) * this.dpr;
    const { tx, ty, bob } = this.origin(performance.now() / 1000);
    return { x: (sx - tx) / this.cam.z, y: (sy - ty - bob * this.cam.z) / this.cam.z, sx, sy };
  }

  /** What is under a screen point: a tree's pixels first, then the tile. */
  hitTest(clientX: number, clientY: number): Hit | null {
    if (!this.world) return null;
    const { x, y } = this.toArt(clientX, clientY);
    if (this.mio) {
      const m = this.mio;
      if (x > m.x - 8 && x < m.x + 8 && y > m.y - 26 && y < m.y + 2) return { companion: true };
    }
    for (let k = this.items.length - 1; k >= 0; k--) {
      const d = this.items[k];
      if (d.kind !== 'tree' || !d.plot) {
        if (d.prop && (d.prop.kind === 'cabin' || d.prop.uid)) {
          const s = this.sprite(`p:${d.prop.kind}:${d.prop.seed}`, () => propSprite(d.prop!));
          const lx = Math.floor(x - (d.x - s.buf.ax));
          const ly = Math.floor(y - (d.y - s.buf.ay));
          if (s.buf.get(lx, ly)) return { prop: d.prop };
        }
        continue;
      }
      const s = this.treeSprite(d.plot, 0);
      const lx = Math.floor(x - (d.x - s.buf.ax));
      const ly = Math.floor(y - (d.y - s.buf.ay));
      if (s.buf.get(lx, ly)) return { plot: d.plot };
    }
    const tile = tileAt(Math.floor(x), Math.floor(y));
    const plot = this.world.plots.find(p => p.i === tile.i && p.j === tile.j);
    return plot ? { plot } : null;
  }

  private moveGhost(clientX: number, clientY: number) {
    const { x, y } = this.toArt(clientX, clientY);
    const t = tileAt(Math.floor(x), Math.floor(y - 4));
    if (!this.ghost || this.ghost.i !== t.i || this.ghost.j !== t.j) {
      this.ghost = { i: t.i, j: t.j };
      this.dirty = true;
    }
  }

  private bindInput() {
    const c = this.canvas;
    const down = (e: PointerEvent) => {
      if (!this.interactive) return;
      c.setPointerCapture(e.pointerId);
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.editor && this.pointers.size === 1) {
        // build mode: pressing on a tree or an item picks it up (drag to move).
        // While something is already in hand, only that thing can be grabbed;
        // any other press is a tap to set it down (or a drag to pan).
        const picked = this.carryOfHit(this.hitTest(e.clientX, e.clientY));
        const held = this.editor.carry;
        const same = held && picked && (held.kind === 'tree' ? picked.kind === 'tree' && picked.date === held.date : picked.kind === 'item' && picked.uid === held.uid);
        if (picked && (!held || same)) {
          this.editor.onPick(picked);
          this.carryDrag = { x: e.clientX, y: e.clientY, moved: false };
          this.ghost = this.tileOf(picked);
          this.dirty = true;
          return;
        }
      }
      if (this.pointers.size === 1) this.drag = { x: e.clientX, y: e.clientY, cx: this.cam.x, cy: this.cam.y, moved: false };
      if (this.pointers.size === 2) {
        const [a, b] = [...this.pointers.values()];
        this.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) };
        this.drag = null;
      }
    };
    const move = (e: PointerEvent) => {
      if (!this.interactive) return;
      if (this.pointers.has(e.pointerId)) this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.pinch && this.pointers.size === 2) {
        const [a, b] = [...this.pointers.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (d / this.pinch.d > 1.25 || d / this.pinch.d < 0.8) {
          const r = c.getBoundingClientRect();
          this.zoomBy(d > this.pinch.d ? 1 : -1, { x: ((a.x + b.x) / 2 - r.left) * this.dpr, y: ((a.y + b.y) / 2 - r.top) * this.dpr });
          this.pinch.d = d;
        }
        return;
      }
      if (this.carryDrag) {
        if (Math.hypot(e.clientX - this.carryDrag.x, e.clientY - this.carryDrag.y) > 5) this.carryDrag.moved = true;
        this.moveGhost(e.clientX, e.clientY);
        return;
      }
      if (this.editor?.carry && !this.drag && e.pointerType === 'mouse') this.moveGhost(e.clientX, e.clientY);
      if (this.drag) {
        const dx = e.clientX - this.drag.x;
        const dy = e.clientY - this.drag.y;
        if (!this.drag.moved && Math.hypot(dx, dy) > 5) this.drag.moved = true;
        if (this.drag.moved) {
          this.cam.x = this.drag.cx - (dx * this.dpr) / this.cam.z;
          this.cam.y = this.drag.cy - (dy * this.dpr) / this.cam.z;
          this.goal = null;
          this.userMoved = true;
          this.clampCam();
          this.dirty = true;
          c.style.cursor = 'grabbing';
        }
        return;
      }
      if (e.pointerType === 'mouse') {
        const hit = this.hitTest(e.clientX, e.clientY);
        const same = hit?.plot?.date === this.hover?.plot?.date && hit?.prop === this.hover?.prop;
        if (!same) {
          this.hover = hit;
          this.dirty = true;
        }
        c.style.cursor = this.editor ? (this.carryOfHit(hit) ? 'grab' : this.editor.carry ? 'crosshair' : 'grab') : hit?.plot || hit?.companion ? 'pointer' : 'grab';
        const r = c.getBoundingClientRect();
        this.opts.onHover?.(hit, hit ? { x: e.clientX - r.left, y: e.clientY - r.top } : null);
      }
    };
    const up = (e: PointerEvent) => {
      const wasDrag = this.drag?.moved;
      this.pointers.delete(e.pointerId);
      if (this.carryDrag) {
        // released after dragging: drop it here; a plain tap keeps it in hand
        if (this.carryDrag.moved && this.ghost) this.editor?.onDrop(this.ghost.i, this.ghost.j);
        this.carryDrag = null;
        this.drag = null;
        return;
      }
      if (this.editor?.carry && this.drag && !wasDrag && this.pointers.size === 0) {
        this.moveGhost(e.clientX, e.clientY);
        if (this.ghost) this.editor.onDrop(this.ghost.i, this.ghost.j);
        this.drag = null;
        return;
      }
      if (this.pointers.size < 2) this.pinch = null;
      if (this.pointers.size === 0) {
        if (this.drag && !wasDrag) {
          const hit = this.hitTest(e.clientX, e.clientY);
          if (this.editor) {
            /* build mode: taps only pick up and drop */
          } else if (hit?.companion) this.opts.onCompanion?.();
          else this.opts.onSelect?.(hit?.plot ?? null);
          if (hit?.prop && !this.editor) {
            const r = c.getBoundingClientRect();
            this.opts.onHover?.(hit, { x: e.clientX - r.left, y: e.clientY - r.top });
          }
        }
        this.drag = null;
        c.style.cursor = 'grab';
      }
    };
    const leave = () => {
      if (this.hover) {
        this.hover = null;
        this.dirty = true;
      }
      this.opts.onHover?.(null, null);
    };
    const wheel = (e: WheelEvent) => {
      if (!this.interactive) return;
      e.preventDefault();
      this.wheelAcc += e.deltaY;
      // one notch of a wheel (Windows reports 100 / display scale, so 66 at 150%); a pad adds up small deltas
      if (Math.abs(this.wheelAcc) < 50) return;
      const r = c.getBoundingClientRect();
      this.zoomBy(this.wheelAcc < 0 ? 1 : -1, { x: (e.clientX - r.left) * this.dpr, y: (e.clientY - r.top) * this.dpr });
      this.wheelAcc = 0;
    };
    const key = (e: KeyboardEvent) => {
      if (!this.interactive) return;
      const step = 24 / Math.max(1, this.cam.z / this.dpr);
      const moves: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
      if (moves[e.key]) {
        e.preventDefault();
        this.cam.x += moves[e.key][0];
        this.cam.y += moves[e.key][1];
        this.goal = null;
        this.userMoved = true;
        this.clampCam();
        this.dirty = true;
      } else if (e.key === '+' || e.key === '=') this.zoomBy(1);
      else if (e.key === '-') this.zoomBy(-1);
      else if (e.key === '0') this.fitAll();
    };
    c.addEventListener('pointerdown', down);
    c.addEventListener('pointermove', move);
    c.addEventListener('pointerup', up);
    c.addEventListener('pointercancel', up);
    c.addEventListener('pointerleave', leave);
    c.addEventListener('wheel', wheel, { passive: false });
    c.addEventListener('keydown', key);
    this.setInteractive(this.interactive);
    this.cleanup.push(() => {
      c.removeEventListener('pointerdown', down);
      c.removeEventListener('pointermove', move);
      c.removeEventListener('pointerup', up);
      c.removeEventListener('pointercancel', up);
      c.removeEventListener('pointerleave', leave);
      c.removeEventListener('wheel', wheel);
      c.removeEventListener('keydown', key);
    });
  }
}

/** 32×16 tile outline for hover / selection. */
/** A tile-shaped highlight: its edge in `color`, and its inside in `fill` if given. */
function diamond(color: number, fill = 0) {
  const b = new Buf(32, 17);
  for (let y = 0; y < 16; y++)
    for (let x = 0; x < 32; x++) {
      const t = tileAt(x - 16, y);
      const inside = t.i === 0 && t.j === 0;
      if (!inside) continue;
      const edge = [
        [-1, 0],
        [1, 0],
        [0, -1],
        [0, 1],
      ].some(([dx, dy]) => {
        const u = tileAt(x - 16 + dx, y + dy);
        return u.i !== 0 || u.j !== 0;
      });
      if (edge) b.set(x, y, color);
      else if (fill) b.set(x, y, fill);
    }
  return b;
}
