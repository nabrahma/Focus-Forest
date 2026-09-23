import { useId, useRef } from 'react';
import { gsap } from 'gsap';
import { DrawSVGPlugin } from 'gsap/DrawSVGPlugin';
import { useGSAP } from '@gsap/react';

gsap.registerPlugin(useGSAP, DrawSVGPlugin);

/**
 * Tree — the daily tree, drawn like a riso-printed sticker: scalloped leafy
 * canopies in flat layered tones, ink outlines, and a little striped field
 * mound underneath. One component renders every state in the PRD:
 *
 *   stage 0–4   Seed · Sprout · Sapling · Young Tree · Full Tree   (PRD 3.4)
 *   glow  0–4   none · shimmer · faint · strong · full golden       (PRD 3.5)
 *   bare        a missed day — dry, cracked soil that cannot be hidden
 */

export type TreeStage = 0 | 1 | 2 | 3 | 4;
export type GlowLevel = 0 | 1 | 2 | 3 | 4;

export interface TreeProps {
  stage: number;
  glow?: number;
  bare?: boolean;
  /** Plain field with nothing planted (a past day with no row, or the future). */
  empty?: boolean;
  /** An abandoned session — a drooping, dried-out sapling. */
  withered?: boolean;
  /** Pixel width; height follows the 200×220 aspect ratio. */
  size?: number;
  /** Sway, sparkles and aura motion. Turn off for dense grids. */
  animated?: boolean;
  /** Rustles and drops leaves when touched or hovered. For hero trees. */
  interactive?: boolean;
  /** Draw the field mound under the tree. */
  tile?: boolean;
  /** Replay the grow-in animation whenever this key changes. */
  growKey?: string | number;
  /** Play each growKey's animation once per visit, not on every remount. */
  growOnce?: boolean;
  /** Phase offset for sway so neighbouring trees don't move in lockstep. */
  swayDelay?: number;
  className?: string;
  title?: string;
  /** Position when nested inside a parent <svg> (scene composition). */
  x?: number;
  y?: number;
}

const INK = '#1E1E1C';

// ── Palettes (dark → mid → light, plus a leaf-mark tone) ─────────────────────
interface Palette { dark: string; mid: string; light: string; tick: string }
const LEAVES: Record<'green' | 'sunlit' | 'golden' | 'withered', Palette> = {
  green:    { dark: '#4F7F3A', mid: '#6F9E4E', light: '#A6C877', tick: '#3C6A2C' },
  sunlit:   { dark: '#6E9537', mid: '#95B946', light: '#D2E27E', tick: '#58792A' },
  golden:   { dark: '#C98A1E', mid: '#E6AE3A', light: '#F7DA7C', tick: '#A56F12' },
  withered: { dark: '#7B6247', mid: '#9A7D5A', light: '#BFA27A', tick: '#5E4A36' },
};
const TRUNK = { fill: '#8A5A3B', light: '#B47D53' };
const FIELD = { top: '#9DB36E', stripe: '#EAE3C6', shade: '#86A05A' };
const SOIL = { top: '#C99868', crack: INK, pebble: '#F1E9D8' };

// Geometry (viewBox 0 0 200 220). Trees stand on (GX, GY).
const GX = 100;
const GY = 176;

/** Base geometry, for composing scenes out of several trees. */
export const TREE_BASE = { GX, GY, VIEW_W: 200, VIEW_H: 220 } as const;

// ── Deterministic shape helpers ──────────────────────────────────────────────
function rand(i: number, seed: number) {
  const v = Math.sin(i * 12.9898 + seed * 78.233) * 43758.5453;
  return v - Math.floor(v);
}
const f = (n: number) => n.toFixed(1);

/** A leafy, scalloped blob — the bumpy edge of a riso bush or cloud. */
function scallop(cx: number, cy: number, r: number, n: number, seed: number, squash = 0.94) {
  const pts: [number, number, number][] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2 + (rand(i, seed) - 0.5) * 0.3;
    const rr = r * (0.9 + rand(i + 11, seed) * 0.12);
    pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr * squash, a]);
  }
  let d = `M${f(pts[0][0])} ${f(pts[0][1])}`;
  for (let i = 0; i < n; i++) {
    const p = pts[i];
    const q = pts[(i + 1) % n];
    let a2 = q[2];
    if (a2 < p[2]) a2 += Math.PI * 2;
    const mid = (p[2] + a2) / 2;
    const bulge = r * (1.2 + rand(i + 23, seed) * 0.08);
    d += ` Q${f(cx + Math.cos(mid) * bulge)} ${f(cy + Math.sin(mid) * bulge * squash)} ${f(q[0])} ${f(q[1])}`;
  }
  return d + 'Z';
}

interface Blob { cx: number; cy: number; r: number; n: number; seed: number }

interface CanopyGeom {
  outline: string[];
  mid: string[];
  light: string[];
  ticks: string[];
}

function canopy(blobs: Blob[]): CanopyGeom {
  const ticks: string[] = [];
  blobs.forEach((b, bi) => {
    for (let k = 0; k < Math.max(2, Math.round(b.r / 9)); k++) {
      const a = rand(k + bi * 7, b.seed + 5) * Math.PI * 2;
      const d = b.r * (0.25 + rand(k + 3, b.seed) * 0.5);
      const x = b.cx + Math.cos(a) * d;
      const y = b.cy + Math.sin(a) * d;
      const w = 3 + (b.r / 12);
      ticks.push(`M${f(x - w)} ${f(y)} Q${f(x)} ${f(y + w * 0.9)} ${f(x + w)} ${f(y)}`);
    }
  });
  return {
    outline: blobs.map(b => scallop(b.cx, b.cy, b.r, b.n, b.seed)),
    mid: blobs.map(b => scallop(b.cx - b.r * 0.1, b.cy - b.r * 0.13, b.r * 0.8, b.n, b.seed + 1)),
    light: blobs.map(b => scallop(b.cx - b.r * 0.3, b.cy - b.r * 0.34, b.r * 0.42, Math.max(5, b.n - 2), b.seed + 2)),
    ticks,
  };
}

// Canopies are static per stage, so they're computed once at module load.
const SAPLING = canopy([
  { cx: 100, cy: 104, r: 19, n: 7, seed: 3 },
  { cx: 86, cy: 116, r: 12, n: 6, seed: 4 },
  { cx: 115, cy: 114, r: 13, n: 6, seed: 5 },
]);
const YOUNG = canopy([
  { cx: 100, cy: 92, r: 30, n: 9, seed: 7 },
  { cx: 75, cy: 108, r: 19, n: 7, seed: 8 },
  { cx: 126, cy: 106, r: 20, n: 7, seed: 9 },
  { cx: 101, cy: 62, r: 20, n: 7, seed: 10 },
]);
const FULL = canopy([
  { cx: 100, cy: 112, r: 26, n: 8, seed: 21 },
  { cx: 64, cy: 100, r: 25, n: 8, seed: 12 },
  { cx: 136, cy: 98, r: 26, n: 8, seed: 13 },
  { cx: 100, cy: 78, r: 35, n: 10, seed: 11 },
  { cx: 78, cy: 58, r: 23, n: 8, seed: 14 },
  { cx: 123, cy: 56, r: 24, n: 8, seed: 15 },
  { cx: 100, cy: 34, r: 21, n: 8, seed: 16 },
]);

function Canopy({ geom, palette, clipId }: { geom: CanopyGeom; palette: Palette; clipId: string }) {
  return (
    <g>
      <defs>
        <clipPath id={clipId}>
          {geom.outline.map((d, i) => <path key={i} d={d} />)}
        </clipPath>
      </defs>
      {/* Ink outline of the union: strokes first, fills on top. */}
      {geom.outline.map((d, i) => (
        <path key={`o${i}`} d={d} fill={INK} stroke={INK} strokeWidth={5.2} strokeLinejoin="round" />
      ))}
      {geom.outline.map((d, i) => <path key={`b${i}`} d={d} fill={palette.dark} />)}
      <g clipPath={`url(#${clipId})`}>
        {geom.mid.map((d, i) => <path key={`m${i}`} d={d} fill={palette.mid} />)}
        {geom.light.map((d, i) => <path key={`l${i}`} d={d} fill={palette.light} />)}
        {geom.ticks.map((d, i) => (
          <path key={`t${i}`} d={d} stroke={palette.tick} strokeWidth={1.8} fill="none" strokeLinecap="round" opacity={0.75} />
        ))}
      </g>
    </g>
  );
}

/** Almond leaf pointing from (x,y) at `angle` degrees, ink outlined. */
function Leaf({ x, y, angle, len, fill, vein }: { x: number; y: number; angle: number; len: number; fill: string; vein: string }) {
  const w = len * 0.44;
  return (
    <g transform={`translate(${x} ${y}) rotate(${angle})`}>
      <path
        d={`M0 0 C ${w} ${-len * 0.28}, ${w * 0.75} ${-len * 0.86}, 0 ${-len} C ${-w * 0.75} ${-len * 0.86}, ${-w} ${-len * 0.28}, 0 0 Z`}
        fill={fill}
        stroke={INK}
        strokeWidth={2}
        strokeLinejoin="round"
      />
      <path d={`M0 -2 L0 ${-len * 0.78}`} stroke={vein} strokeWidth={1.4} strokeLinecap="round" />
    </g>
  );
}

/** Four-point sparkle, sticker style. */
function Sparkle({ x, y, r, delay }: { x: number; y: number; r: number; delay: number }) {
  return (
    <path
      className="ff-twinkle"
      style={{ ['--twinkle-delay' as string]: `${delay}s` }}
      d={`M${x} ${y - r} Q${x + r * 0.2} ${y - r * 0.2} ${x + r} ${y} Q${x + r * 0.2} ${y + r * 0.2} ${x} ${y + r} Q${x - r * 0.2} ${y + r * 0.2} ${x - r} ${y} Q${x - r * 0.2} ${y - r * 0.2} ${x} ${y - r} Z`}
      fill="#F7DA7C"
      stroke={INK}
      strokeWidth={1.3}
      strokeLinejoin="round"
    />
  );
}

// ── Ground ───────────────────────────────────────────────────────────────────
const MOUND = `M22 184 C 34 163, 166 163, 178 184 C 170 201, 30 201, 22 184 Z`;

export function Mound({ bare = false, faded = false }: { bare?: boolean; faded?: boolean }) {
  const clip = useId().replace(/:/g, '');
  if (bare) {
    return (
      <g>
        <path d={MOUND} fill={SOIL.top} stroke={INK} strokeWidth={2.5} strokeLinejoin="round" />
        <path d="M58 182 l10 4 l7 -5 l9 6 l8 -3" stroke={SOIL.crack} strokeWidth={1.8} fill="none" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M108 190 l8 -5 l10 3 l7 -4" stroke={SOIL.crack} strokeWidth={1.6} fill="none" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M112 175 l5 5 l-2 5" stroke={SOIL.crack} strokeWidth={1.4} fill="none" strokeLinecap="round" />
        <ellipse cx={140} cy={184} rx={4} ry={2.6} fill={SOIL.pebble} stroke={INK} strokeWidth={1.3} />
        <ellipse cx={48} cy={188} rx={3} ry={2} fill={SOIL.pebble} stroke={INK} strokeWidth={1.2} />
        <ellipse cx={96} cy={194} rx={2.4} ry={1.6} fill={INK} opacity={0.5} />
      </g>
    );
  }
  return (
    <g opacity={faded ? 0.55 : 1}>
      <defs>
        <clipPath id={`m${clip}`}>
          <path d={MOUND} />
        </clipPath>
      </defs>
      <path d={MOUND} fill={FIELD.top} stroke={INK} strokeWidth={2.5} strokeLinejoin="round" />
      <g clipPath={`url(#m${clip})`}>
        <path d="M18 196 C 60 184, 140 184, 182 196 L182 204 L18 204 Z" fill={FIELD.shade} />
        <path d="M34 181 C 70 171, 128 171, 168 181" stroke={FIELD.stripe} strokeWidth={2.6} fill="none" strokeLinecap="round" />
        <path d="M28 190 C 72 179, 128 179, 172 190" stroke={FIELD.stripe} strokeWidth={2.6} fill="none" strokeLinecap="round" />
      </g>
      <path d={MOUND} fill="none" stroke={INK} strokeWidth={2.5} strokeLinejoin="round" />
      {[[48, 178], [150, 177], [128, 190]].map(([x, y], i) => (
        <path key={i} d={`M${x - 3.5} ${y} q0.5 -3 -1 -5 M${x} ${y} l0 -6.5 M${x + 3.5} ${y} q-0.5 -3 1 -5`} stroke={INK} strokeWidth={1.5} fill="none" strokeLinecap="round" />
      ))}
    </g>
  );
}

// ── Stages ───────────────────────────────────────────────────────────────────
// Parts carry data-part so the growth timeline can build a tree piece by piece.
function DirtBump() {
  return <path d={`M${GX - 17} ${GY + 2} C ${GX - 12} ${GY - 9}, ${GX + 12} ${GY - 9}, ${GX + 17} ${GY + 2} Z`} fill="#A8764C" stroke={INK} strokeWidth={2.2} strokeLinejoin="round" />;
}

function Seed() {
  return (
    <g>
      <DirtBump />
      <g data-part="seed">
        <ellipse cx={GX + 1} cy={GY - 8} rx={4.6} ry={6} fill="#6B4428" stroke={INK} strokeWidth={1.8} transform={`rotate(-20 ${GX + 1} ${GY - 8})`} />
        <ellipse cx={GX - 0.5} cy={GY - 10} rx={1.3} ry={2.2} fill="#C7925F" transform={`rotate(-20 ${GX} ${GY - 10})`} />
      </g>
    </g>
  );
}

function Sprout({ p }: { p: Palette }) {
  const stem = `M${GX} ${GY - 4} C ${GX - 2} ${GY - 14}, ${GX + 3} ${GY - 20}, ${GX} ${GY - 30}`;
  return (
    <g>
      <DirtBump />
      <g data-part="stem">
        <path d={stem} stroke={INK} strokeWidth={5.4} fill="none" strokeLinecap="round" />
        <path d={stem} stroke={p.mid} strokeWidth={2.6} fill="none" strokeLinecap="round" />
      </g>
      <g data-part="leaf" data-o={`${GX} ${GY - 28}`}>
        <Leaf x={GX} y={GY - 28} angle={-60} len={19} fill={p.light} vein={p.dark} />
      </g>
      <g data-part="leaf" data-o={`${GX} ${GY - 29}`}>
        <Leaf x={GX} y={GY - 29} angle={56} len={21} fill={p.mid} vein={p.dark} />
      </g>
    </g>
  );
}

function Trunk({ top, width, branches = [] }: { top: number; width: number; branches?: [number, number, number, number][] }) {
  const w = width / 2;
  const tw = w * 0.55;
  const d = `M${GX - w} ${GY + 1} C ${GX - w * 0.7} ${GY - 20}, ${GX - tw} ${top + 20}, ${GX - tw} ${top} L${GX + tw} ${top} C ${GX + tw} ${top + 20}, ${GX + w * 0.7} ${GY - 20}, ${GX + w} ${GY + 1} Z`;
  return (
    <g data-part="trunk">
      {branches.map(([x1, y1, x2, y2], i) => (
        <g key={i}>
          <path d={`M${x1} ${y1} L${x2} ${y2}`} stroke={INK} strokeWidth={7.5} strokeLinecap="round" />
          <path d={`M${x1} ${y1} L${x2} ${y2}`} stroke={TRUNK.fill} strokeWidth={3.5} strokeLinecap="round" />
        </g>
      ))}
      <path d={d} fill={TRUNK.fill} stroke={INK} strokeWidth={2.4} strokeLinejoin="round" />
      <path d={`M${GX - w * 0.35} ${GY - 4} C ${GX - w * 0.3} ${GY - 24}, ${GX - tw * 0.4} ${top + 24}, ${GX - tw * 0.35} ${top + 6}`} stroke={TRUNK.light} strokeWidth={2} fill="none" strokeLinecap="round" />
    </g>
  );
}

const FRUIT: [number, number][] = [[70, 104], [126, 70], [140, 104], [92, 50], [110, 96], [80, 78], [118, 38]];

/** Canopy (and fruit) inside a lag group, so the leaves trail the trunk in the wind. */
function Crown({ geom, p, clipId, fruit, golden, lag }: { geom: CanopyGeom; p: Palette; clipId: string; fruit?: boolean; golden?: boolean; lag: boolean }) {
  return (
    <g className={lag ? 'ff-lag' : undefined}>
      <g data-part="canopy">
        <Canopy geom={geom} palette={p} clipId={clipId} />
        {fruit &&
          FRUIT.map(([x, y], i) => (
            <g key={i} data-part="fruit" data-o={`${x} ${y}`}>
              {golden ? (
                <path d={`M${x} ${y - 4} L${x + 1.2} ${y - 1.2} L${x + 4} ${y} L${x + 1.2} ${y + 1.2} L${x} ${y + 4} L${x - 1.2} ${y + 1.2} L${x - 4} ${y} L${x - 1.2} ${y - 1.2} Z`} fill="#FFF6D8" stroke={INK} strokeWidth={0.9} />
              ) : (
                <circle cx={x} cy={y} r={3.4} fill="#EE7B4E" stroke={INK} strokeWidth={1.4} />
              )}
            </g>
          ))}
      </g>
    </g>
  );
}

function Withered() {
  const p = LEAVES.withered;
  return (
    <g transform={`rotate(12 ${GX} ${GY})`}>
      <DirtBump />
      <path d={`M${GX} ${GY - 2} C ${GX + 2} ${GY - 24}, ${GX - 4} ${GY - 44}, ${GX + 6} ${GY - 62}`} stroke={INK} strokeWidth={6} fill="none" strokeLinecap="round" />
      <path d={`M${GX} ${GY - 2} C ${GX + 2} ${GY - 24}, ${GX - 4} ${GY - 44}, ${GX + 6} ${GY - 62}`} stroke="#8A6A4A" strokeWidth={3} fill="none" strokeLinecap="round" />
      <Leaf x={GX + 5} y={GY - 58} angle={130} len={18} fill={p.mid} vein={p.dark} />
      <Leaf x={GX - 1} y={GY - 40} angle={-140} len={17} fill={p.light} vein={p.dark} />
      <Leaf x={GX + 1} y={GY - 30} angle={150} len={15} fill={p.dark} vein={p.tick} />
      <Leaf x={GX + 30} y={GY - 2} angle={96} len={13} fill={p.light} vein={p.dark} />
    </g>
  );
}

// Where the canopy sits for each stage — centres the glow and anchors growth.
const CANOPY: Record<number, { cy: number; r: number; base: number }> = {
  0: { cy: GY - 10, r: 20, base: GY },
  1: { cy: GY - 28, r: 26, base: GY - 26 },
  2: { cy: 108, r: 34, base: 124 },
  3: { cy: 90, r: 56, base: 126 },
  4: { cy: 78, r: 76, base: 134 },
};

const SPARKLE_SPOTS: [number, number][] = [
  [-0.82, -0.35], [0.86, -0.2], [-0.36, -0.95], [0.52, -0.82], [-0.95, 0.35], [0.95, 0.45], [0.05, -1.1],
];

// Loose leaves that fall when the tree is rustled.
const DROPS: [number, number, number][] = [[-0.55, 0.2, 20], [0.5, 0.05, -35], [0.1, 0.35, 60]];

// growKeys that already played, for trees marked growOnce.
const played = new Set<string>();

function prefersReducedMotion() {
  return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

// ── Component ────────────────────────────────────────────────────────────────
export default function Tree({
  stage,
  glow = 0,
  bare = false,
  empty = false,
  withered = false,
  size = 200,
  animated = true,
  interactive = false,
  tile = true,
  growKey,
  growOnce = false,
  swayDelay = 0,
  className,
  title,
  x,
  y,
}: TreeProps) {
  const uid = useId().replace(/:/g, '');
  const root = useRef<SVGSVGElement>(null);
  const s = Math.max(0, Math.min(4, Math.round(stage))) as TreeStage;
  const g = bare ? 0 : (Math.max(0, Math.min(4, Math.round(glow))) as GlowLevel);
  const palette = g >= 4 ? LEAVES.golden : g === 3 ? LEAVES.sunlit : LEAVES.green;
  const c = CANOPY[s];
  const height = (size * 220) / 200;
  const sparkleCount = [0, 2, 3, 5, 7][g];
  const planted = !bare && !empty && !withered;
  const swaying = animated && s > 0;

  // Growth: the seed drops in, the stem draws, leaves unfold; trunks rise, the
  // crown springs open and the fruit pops — one orchestrated moment per stage.
  const { contextSafe } = useGSAP(
    () => {
      if (growKey === undefined || !planted || prefersReducedMotion()) return;
      if (growOnce) {
        if (played.has(String(growKey))) return;
        played.add(String(growKey));
      }
      const q = gsap.utils.selector(root);
      const tl = gsap.timeline();
      const seed = q('[data-part=seed]');
      if (seed.length) tl.from(seed, { y: -46, opacity: 0, duration: 0.7, ease: 'bounce.out' }, 0);
      const stem = q('[data-part=stem] path');
      if (stem.length) tl.from(stem, { drawSVG: '0%', duration: 0.6, ease: 'power2.out' }, 0.05);
      q('[data-part=leaf]').forEach((el: Element, i: number) =>
        tl.from(el, { scale: 0, svgOrigin: (el as SVGElement).dataset.o, duration: 0.6, ease: 'back.out(2.4)' }, 0.45 + i * 0.1)
      );
      const trunk = q('[data-part=trunk]');
      if (trunk.length) tl.from(trunk, { scaleY: 0, svgOrigin: `${GX} ${GY + 1}`, duration: 0.65, ease: 'power3.out' }, 0);
      const canopy = q('[data-part=canopy]');
      if (canopy.length) tl.from(canopy, { scale: 0, svgOrigin: `${GX} ${c.base}`, duration: 0.8, ease: 'back.out(1.5)' }, 0.32);
      q('[data-part=fruit]').forEach((el: Element, i: number) =>
        tl.from(el, { scale: 0, svgOrigin: (el as SVGElement).dataset.o, duration: 0.45, ease: 'back.out(3)' }, 0.95 + i * 0.06)
      );
      const halo = q('[data-part=halo]');
      if (halo.length) tl.from(halo, { scale: 0.3, opacity: 0, svgOrigin: `${GX} ${c.cy}`, duration: 1, ease: 'power2.out' }, 0.55);
    },
    { scope: root, dependencies: [growKey, s], revertOnUpdate: true }
  );

  // Touch the tree and it rustles, shaking a few leaves loose.
  const rustle = contextSafe(() => {
    const el = root.current;
    if (!el || prefersReducedMotion()) return;
    const crown = el.querySelector('[data-part=canopy]') ?? el.querySelector('[data-part=stem]');
    if (!crown || gsap.isTweening(crown)) return;
    gsap.fromTo(crown, { rotation: 0 }, { keyframes: { rotation: [0, -4, 3, -1.6, 0.6, 0] }, duration: 1, ease: 'sine.inOut', svgOrigin: `${GX} ${c.base}` });
    gsap.fromTo(
      el.querySelectorAll('[data-part=drop]'),
      { opacity: 1, x: 0, y: 0, rotation: 0 },
      {
        opacity: 0,
        x: () => gsap.utils.random(-34, 34),
        y: () => gsap.utils.random(55, 95),
        rotation: () => gsap.utils.random(-220, 220),
        duration: 1.7,
        ease: 'power1.in',
        stagger: 0.14,
      }
    );
  });

  const label =
    title ??
    (bare ? 'Bare soil — no sessions this day' : empty ? 'Nothing planted' : withered ? 'Withered sapling' : `${STAGE_NAMES[s]}${g ? `, glow ${g} of 4` : ''}`);

  return (
    <svg
      ref={root}
      viewBox="0 0 200 220"
      x={x}
      y={y}
      width={size}
      height={height}
      className={className}
      role="img"
      aria-label={label}
      style={{ overflow: 'visible' }}
      onPointerEnter={interactive ? rustle : undefined}
      onClick={interactive ? rustle : undefined}
    >
      {tile && <Mound bare={bare} faded={empty && !bare} />}

      {withered && <Withered />}

      {planted && (
        <>
          {/* Flat riso shadow under the canopy */}
          <ellipse cx={GX + 3} cy={GY + 2} rx={[12, 14, 20, 38, 54][s]} ry={[3.5, 4, 5, 8, 10][s]} fill={INK} opacity={0.18} />

          {/* Glow: a flat sun disc behind the tree; full golden adds turning rays. */}
          {g > 0 && (
            <g data-part="halo">
              <g className={animated ? 'ff-aura' : undefined}>
                <circle cx={GX} cy={c.cy} r={c.r * (0.95 + g * 0.1)} fill={g >= 4 ? '#F3CF6A' : '#F8E4AE'} opacity={[0, 0.55, 0.75, 0.9, 0.7][g]} />
              </g>
              {g >= 4 && (
                <g className={animated ? 'ff-spin-slow' : undefined}>
                  {Array.from({ length: 16 }, (_, i) => {
                    const a = (i / 16) * Math.PI * 2;
                    const r1 = c.r * 1.26;
                    const r2 = c.r * (i % 2 ? 1.36 : 1.46);
                    return (
                      <line key={i} x1={GX + Math.cos(a) * r1} y1={c.cy + Math.sin(a) * r1} x2={GX + Math.cos(a) * r2} y2={c.cy + Math.sin(a) * r2} stroke="#E3A92E" strokeWidth={3.2} strokeLinecap="round" />
                    );
                  })}
                </g>
              )}
            </g>
          )}

          {/* Wind bends the whole plant from the ground up. */}
          <g
            className={swaying ? 'ff-bend' : undefined}
            style={{
              ['--sway-delay' as string]: `${swayDelay}s`,
              ['--sway-amp' as string]: s >= 3 ? '1.3deg' : '2.6deg',
            }}
          >
            {s === 0 && <Seed />}
            {s === 1 && <Sprout p={palette} />}
            {s === 2 && (
              <>
                <Trunk top={112} width={7} />
                <Crown geom={SAPLING} p={palette} clipId={`c${uid}`} lag={swaying} />
              </>
            )}
            {s === 3 && (
              <>
                <Trunk top={104} width={11} branches={[[GX - 1, 140, 80, 116], [GX + 1, 136, 120, 112]]} />
                <Crown geom={YOUNG} p={palette} clipId={`c${uid}`} lag={swaying} />
              </>
            )}
            {s === 4 && (
              <>
                <Trunk top={100} width={15} branches={[[GX - 2, 140, 70, 108], [GX + 2, 134, 132, 104], [GX, 120, 100, 86]]} />
                <Crown geom={FULL} p={palette} clipId={`c${uid}`} fruit golden={g >= 4} lag={swaying} />
              </>
            )}
          </g>

          {interactive && s >= 2 &&
            DROPS.map(([dx, dy, rot], i) => (
              <g key={i} data-part="drop" style={{ opacity: 0 }}>
                <g transform={`translate(${GX + dx * c.r} ${c.cy + dy * c.r}) rotate(${rot})`}>
                  <path d="M0 0 C 5 -3, 5 -10, 0 -13 C -5 -10, -5 -3, 0 0 Z" fill={i === 1 ? palette.light : palette.mid} stroke={INK} strokeWidth={1.4} />
                </g>
              </g>
            ))}

          {animated &&
            SPARKLE_SPOTS.slice(0, sparkleCount).map(([dx, dy], i) => (
              <Sparkle key={i} x={GX + dx * c.r} y={c.cy + dy * c.r * 0.85} r={3.4 + (i % 3) * 1.5 + (s >= 3 ? 1.6 : 0)} delay={i * 0.37} />
            ))}

          {animated && g >= 4 &&
            [-0.5, -0.1, 0.35, 0.7].map((dx, i) => (
              <circle
                key={i}
                className="ff-rise"
                style={{ ['--rise-delay' as string]: `${i * 0.8}s` }}
                cx={GX + dx * c.r}
                cy={c.cy + c.r * 0.35}
                r={2.2}
                fill="#F7DA7C"
                stroke={INK}
                strokeWidth={0.8}
              />
            ))}
        </>
      )}
    </svg>
  );
}

export const STAGE_NAMES = ['Seed', 'Sprout', 'Sapling', 'Young Tree', 'Full Tree'] as const;
export const GLOW_NAMES = ['No glow', 'Slight shimmer', 'Faint glow', 'Strong glow', 'Full golden'] as const;
