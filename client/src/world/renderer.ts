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
  Buf, C, PAL_DAY, PAL_NIGHT, drawBird, drawButterfly, drawCloud, drawMarker, drawSparkle, drawTree, hash2, swayFrame,
} from './art';
import { type Drawable, LANDMARKS, type Landmark, type Plot, type World, drawables, paintGround, propSprite, tileAt, tileCenter } from './world';

type Pal = readonly string[];

function rgba(pal: Pal) {
  return pal.map(h => {
    const v = h.replace('#', '');
    return [parseInt(v.slice(0, 2), 16), parseInt(v.slice(2, 4), 16), parseInt(v.slice(4, 6), 16), v.length > 6 ? parseInt(v.slice(6, 8), 16) : 255];
  });
}
const RGBA_DAY = rgba(PAL_DAY);
const RGBA_NIGHT = rgba(PAL_NIGHT);

/** Render a palette buffer to a canvas (cached by the caller). */
export function bufToCanvas(b: Buf, night = false): HTMLCanvasElement {
  const pal = night ? RGBA_NIGHT : RGBA_DAY;
  const cv = document.createElement('canvas');
  cv.width = b.w;
  cv.height = b.h;
  const ctx = cv.getContext('2d')!;
  const img = ctx.createImageData(b.w, b.h);
  for (let i = 0; i < b.px.length; i++) {
    const c = b.px[i];
    if (!c) continue;
    const p = pal[c];
    img.data[i * 4] = p[0];
    img.data[i * 4 + 1] = p[1];
    img.data[i * 4 + 2] = p[2];
    img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return cv;
}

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
  landmark?: Landmark;
}

export interface RendererOptions {
  interactive?: boolean;
  onSelect?: (plot: Plot | null) => void;
  onHover?: (hit: Hit | null, at: { x: number; y: number } | null) => void;
}

interface Cloud { x: number; y: number; speed: number; seed: number; big: boolean }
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
  private clouds: Cloud[] = [];
  private birds: { x: number; y: number; n: number; speed: number } | null = null;
  private nextBirds = 4;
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
    // celebrate any plot that grew since the last world
    if (prev) {
      const before = new Map(prev.plots.map(p => [p.date, p.stage]));
      for (const p of world.plots) {
        const b = before.get(p.date);
        if (b !== undefined && p.stage > b) this.burst(p);
      }
    }
    if (!prev) this.seedClouds();
    if (!prev) this.reframe(false);
    this.dirty = true;
  }
  private groundBuf: ReturnType<typeof paintGround> | null = null;

  setNight(night: boolean) {
    if (night === this.night) return;
    this.night = night;
    this.cache.clear();
    if (this.groundBuf) this.ground = { cv: bufToCanvas(this.groundBuf.buf, night), ox: this.groundBuf.ox, oy: this.groundBuf.oy };
    this.dirty = true;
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
    const z = this.clampZ(Math.floor(Math.min(fw / (b.x1 - b.x0 + 16), fh / (b.y1 - b.y0 + 8))));
    const target = { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2, z };
    if (animate) this.goal = target;
    else this.cam = target;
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
    const z = this.clampZ(Math.round(scale * this.dpr));
    const target = { x: c.x, y: c.y - 16, z };
    if (animate && !this.still) this.goal = target;
    else this.cam = target;
    this.dirty = true;
  }

  zoomBy(step: number, at?: { x: number; y: number }) {
    const z0 = this.cam.z;
    const z1 = this.clampZ(z0 + step * Math.max(1, Math.round(this.dpr)));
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

  start() {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    const loop = (t: number) => {
      if (!this.running) return;
      this.raf = requestAnimationFrame(loop);
      const dt = t - this.last;
      if (dt < 32 && !this.dirty) return; // ~30 fps is plenty for pixel art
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
    const min = Math.max(1, Math.round(this.dpr));
    return Math.max(min, Math.min(Math.round(9 * this.dpr), z));
  }

  private clampCam() {
    if (!this.world) return;
    const b = this.world.bounds;
    this.cam.x = Math.max(b.x0, Math.min(b.x1, this.cam.x));
    this.cam.y = Math.max(b.y0, Math.min(b.y1, this.cam.y));
  }

  private seedClouds() {
    if (!this.world) return;
    const b = this.world.bounds;
    this.clouds = Array.from({ length: 6 }, (_, k) => ({
      x: b.x0 - 60 + hash2(k, 1, 7) * (b.x1 - b.x0 + 120),
      y: b.y0 - 30 + hash2(k, 2, 7) * (b.y1 - b.y0 + 40),
      speed: 2 + hash2(k, 3, 7) * 4,
      seed: k + 1,
      big: k % 3 === 0,
    }));
  }

  private burst(p: Plot) {
    const c = tileCenter(p.i, p.j);
    for (let k = 0; k < 26; k++) {
      const a = Math.random() * Math.PI * 2;
      const s = 10 + Math.random() * 30;
      this.particles.push({ x: c.x, y: c.y - 10, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 30, life: 0, max: 0.7 + Math.random() * 0.6, color: k % 3 ? C.LIMEL : C.WHITE });
    }
  }

  private tick(dt: number, t: number) {
    const animated = !this.still;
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
      const b = this.world.bounds;
      for (const c of this.clouds) {
        c.x += c.speed * dt;
        if (c.x > b.x1 + 80) c.x = b.x0 - 140;
      }
      this.nextBirds -= dt;
      if (!this.birds && this.nextBirds <= 0) {
        this.birds = { x: b.x0 - 40, y: b.y0 + Math.random() * 30, n: 2 + Math.floor(Math.random() * 3), speed: 22 + Math.random() * 10 };
        this.nextBirds = 14 + Math.random() * 16;
      }
      if (this.birds) {
        this.birds.x += this.birds.speed * dt;
        this.birds.y -= 2 * dt;
        if (this.birds.x > b.x1 + 60) this.birds = null;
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
    const base = `t:${p.species}:${p.stage}:${p.glow}:${p.withered ? 1 : 0}:${p.seed}`;
    const make = () => drawTree({ species: p.species, stage: p.stage, glow: p.glow, withered: p.withered, seed: p.seed });
    if (!sway) return this.sprite(base, make);
    return this.sprite(`${base}:${sway}`, () => swayFrame(this.sprite(base, make).buf, sway));
  }

  private origin(t: number) {
    const bob = this.still ? 0 : Math.round(Math.sin(t * 0.8) * 1);
    const cx = (this.W + this.inset.l - this.inset.r) / 2;
    const cy = (this.H + this.inset.t - this.inset.b) / 2;
    return { tx: Math.round(cx - this.cam.x * this.cam.z), ty: Math.round(cy - this.cam.y * this.cam.z), bob };
  }

  private blit(s: { cv: HTMLCanvasElement }, x: number, y: number, tx: number, ty: number) {
    const z = this.cam.z;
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

    // Background grid with parallax, like graph paper behind the poster.
    const cell = 24 * z;
    const gx = (((Math.round(W / 2 - this.cam.x * z * 0.5)) % cell) + cell) % cell;
    const gy = (((Math.round(H / 2 - this.cam.y * z * 0.5)) % cell) + cell) % cell;
    ctx.fillStyle = pal[C.GRID];
    const lw = Math.max(1, Math.round(z / 3));
    for (let x = gx; x < W; x += cell) ctx.fillRect(x, 0, lw, H);
    for (let y = gy; y < H; y += cell) ctx.fillRect(0, y, W, lw);

    if (this.night) {
      // stars that twinkle in place
      ctx.fillStyle = pal[C.WHITE];
      for (let k = 0; k < 60; k++) {
        const sx = hash2(k, 1, 3) * W;
        const sy = hash2(k, 2, 3) * H * 0.8;
        if (Math.sin(t * (1 + hash2(k, 3, 3) * 2) + k) > 0.2) ctx.fillRect(Math.round(sx), Math.round(sy), z, z);
      }
    }

    const { tx, ty, bob } = this.origin(t);
    // clouds behind the island (slight parallax)
    for (const c of this.clouds) {
      const s = this.sprite(`cloud:${c.seed}:${c.big}`, () => drawCloud(c.seed, c.big));
      const px = c.x + (this.cam.x - c.x) * 0.15;
      this.blit(s, px, c.y, tx, ty);
    }
    if (!this.world || !this.ground) return;

    const oy = ty + bob * z;
    const g = this.ground;
    ctx.drawImage(g.cv, g.ox * z + tx, g.oy * z + oy, g.cv.width * z, g.cv.height * z);

    // tile highlights (under the objects)
    const ring = (p: Plot, color: number) => {
      const c = tileCenter(p.i, p.j);
      const s = this.sprite(`diamond:${color}`, () => diamond(color));
      this.blit(s, c.x - 16, c.y - 8, tx, oy);
    };
    const hoverPlot = this.hover?.plot;
    if (hoverPlot) ring(hoverPlot, C.WHITE);
    const sel = this.selected ? this.world.plots.find(p => p.date === this.selected) : null;
    if (sel) ring(sel, C.INK);

    // objects, back to front
    for (const d of this.items) {
      if (d.kind === 'tree' && d.plot) {
        const p = d.plot;
        let sway: -1 | 0 | 1 = 0;
        if (!this.still && !p.withered && p.stage >= 2) {
          const ph = (hash2(p.i, p.j, 5) * 4) | 0;
          const f = (Math.floor(t / 0.9) + ph) % 4;
          sway = f === 1 ? 1 : f === 3 ? -1 : 0;
        }
        const s = this.treeSprite(p, sway);
        this.blit(s, d.x - s.buf.ax, d.y - s.buf.ay, tx, oy);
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
    }

    // While a session runs, today's tree is the hero: never hidden behind others.
    if (this.liveDate) {
      const d = this.items.find(i => i.plot?.date === this.liveDate);
      if (d?.plot) {
        const s = this.treeSprite(d.plot, 0);
        this.blit(s, d.x - s.buf.ax, d.y - s.buf.ay, tx, oy);
      }
    }

    // today's marker
    const today = this.world.plots.find(p => p.today);
    if (today) {
      const d = this.items.find(i => i.plot === today)!;
      const s = this.treeSprite(today, 0);
      const m = this.sprite('marker', drawMarker);
      const b = this.still ? 0 : Math.round(Math.abs(Math.sin(t * 3)) * -3);
      this.blit(m, d.x - 5, d.y - s.buf.ay + s.top - 15 + b, tx, oy);
    }

    // particles
    for (const p of this.particles) {
      ctx.fillStyle = pal[p.color];
      ctx.fillRect(Math.round(p.x) * z + tx, Math.round(p.y) * z + oy, z, z);
    }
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
    // birds
    if (this.birds) {
      const f = (Math.floor(t * 5) % 2) as 0 | 1;
      const s = this.sprite(`bird:${f}`, () => drawBird(f));
      for (let k = 0; k < this.birds.n; k++) this.blit(s, this.birds.x - k * 9, this.birds.y + (k % 2) * 5 + k * 2, tx, ty);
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
    for (let k = this.items.length - 1; k >= 0; k--) {
      const d = this.items[k];
      if (d.kind !== 'tree' || !d.plot) {
        if (d.prop && (d.prop.kind === 'cabin' || d.prop.kind === 'gate' || d.prop.kind === 'lantern' || d.prop.kind === 'bench' || d.prop.kind === 'sign')) {
          const s = this.sprite(`p:${d.prop.kind}:${d.prop.seed}`, () => propSprite(d.prop!));
          const lx = Math.floor(x - (d.x - s.buf.ax));
          const ly = Math.floor(y - (d.y - s.buf.ay));
          if (s.buf.get(lx, ly)) {
            const lm = LANDMARKS.find(l => l.i === d.prop!.i && l.j === d.prop!.j);
            if (lm) return { landmark: lm };
          }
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

  private bindInput() {
    const c = this.canvas;
    const down = (e: PointerEvent) => {
      if (!this.interactive) return;
      c.setPointerCapture(e.pointerId);
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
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
        const same = hit?.plot?.date === this.hover?.plot?.date && hit?.landmark?.id === this.hover?.landmark?.id;
        if (!same) {
          this.hover = hit;
          this.dirty = true;
        }
        c.style.cursor = hit?.plot ? 'pointer' : 'grab';
        const r = c.getBoundingClientRect();
        this.opts.onHover?.(hit, hit ? { x: e.clientX - r.left, y: e.clientY - r.top } : null);
      }
    };
    const up = (e: PointerEvent) => {
      const wasDrag = this.drag?.moved;
      this.pointers.delete(e.pointerId);
      if (this.pointers.size < 2) this.pinch = null;
      if (this.pointers.size === 0) {
        if (this.drag && !wasDrag) {
          const hit = this.hitTest(e.clientX, e.clientY);
          this.opts.onSelect?.(hit?.plot ?? null);
          if (hit?.landmark) {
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
      if (Math.abs(this.wheelAcc) < 60) return;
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
function diamond(color: number) {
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
    }
  return b;
}
