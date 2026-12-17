/**
 * Island building: the rules, shared word for word by the API (src/services),
 * the client and the client's dev mock. No imports and erasable syntax only,
 * so Node, tsc and Vite can all load it.
 *
 * Economy: every day's tree pays leaves (a full tree pays most, blossoms add
 * more). Leaves buy landmarks and decorations for the island; trees are never
 * spent. Islands are compared by likes from visitors and by an automatic
 * score (see islandScore).
 */

export type ItemId =
  | 'sign' | 'lantern' | 'bench' | 'gate' | 'well' | 'pond' | 'path' | 'fence' | 'flowers' | 'bush' | 'rock'
  // keepsakes: the story leaves these on the island; never sold
  | 'chair' | 'crane' | 'mailbox' | 'flag' | 'sapling';

export interface CatalogItem {
  id: ItemId;
  name: string;
  /** Price in leaves. Selling refunds half, rounded down. */
  cost: number;
  /** How many one island may own. */
  max: number;
  /** 'tile' items repaint the ground (water, stone path); the rest stand on it. */
  layer: 'object' | 'tile';
  /** Landmarks are the bigger, story-worthy pieces. */
  landmark: boolean;
  blurb: string;
  /** Given by a chapter of the story, not bought (see src/shared/story.ts). */
  keepsake?: boolean;
}

export const CATALOG: readonly CatalogItem[] = [
  { id: 'path', name: 'Stone path', cost: 2, max: 150, layer: 'tile', landmark: false, blurb: 'One paving tile. Lead the way.' },
  { id: 'rock', name: 'Mossy rock', cost: 2, max: 40, layer: 'object', landmark: false, blurb: 'Sat here since before the Quiet.' },
  { id: 'flowers', name: 'Wildflowers', cost: 3, max: 60, layer: 'object', landmark: false, blurb: 'A handful of white and blue.' },
  { id: 'fence', name: 'Fence', cost: 3, max: 120, layer: 'object', landmark: false, blurb: 'Cobalt rails. Line a path or a garden.' },
  { id: 'bush', name: 'Bush', cost: 4, max: 40, layer: 'object', landmark: false, blurb: 'Round, green, unbothered.' },
  { id: 'pond', name: 'Pond tile', cost: 8, max: 40, layer: 'tile', landmark: false, blurb: 'Still water. Join several for a pond.' },
  { id: 'sign', name: 'Signpost', cost: 10, max: 4, layer: 'object', landmark: true, blurb: 'Points visitors the right way.' },
  { id: 'bench', name: 'Bench', cost: 20, max: 6, layer: 'object', landmark: true, blurb: 'A place to rest between sessions.' },
  { id: 'lantern', name: 'Stone lantern', cost: 30, max: 8, layer: 'object', landmark: true, blurb: 'Glows at night. Grandma lit one every evening.' },
  { id: 'well', name: 'Wishing well', cost: 45, max: 2, layer: 'object', landmark: true, blurb: 'Drop a leaf in. Make it a good one.' },
  { id: 'gate', name: 'Sky gate', cost: 80, max: 2, layer: 'object', landmark: true, blurb: 'Faces the open sky. Keepers say it calls visitors.' },
  { id: 'chair', name: 'Grandma’s chair', cost: 0, max: 1, layer: 'object', landmark: true, keepsake: true, blurb: 'She read the journal here, every evening.' },
  { id: 'crane', name: 'Sora’s crane', cost: 0, max: 1, layer: 'object', landmark: true, keepsake: true, blurb: 'The left wing is folded wrong. On purpose.' },
  { id: 'mailbox', name: 'Mailbox', cost: 0, max: 1, layer: 'object', landmark: true, keepsake: true, blurb: 'Letters from across the White land here.' },
  { id: 'flag', name: 'Driftfolk flag', cost: 0, max: 1, layer: 'object', landmark: true, keepsake: true, blurb: 'Sewn from the flags of a hundred islands.' },
  { id: 'sapling', name: 'Heartwood shoot', cost: 0, max: 1, layer: 'object', landmark: true, keepsake: true, blurb: 'The first tree, growing again.' },
];

export const CATALOG_BY_ID: Record<ItemId, CatalogItem> = Object.fromEntries(CATALOG.map(c => [c.id, c])) as Record<ItemId, CatalogItem>;

export const isItemId = (v: unknown): v is ItemId => typeof v === 'string' && v in CATALOG_BY_ID;

// ── Species ──────────────────────────────────────────────────────────────────
export const SPECIES_IDS = ['oak', 'pine', 'birch', 'palm', 'maple'] as const;
export type SpeciesId = (typeof SPECIES_IDS)[number];

/** FNV-1a, the hash the island art uses for everything seeded. */
export function hashStr(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** A day's species when none was planted: derived from the date and the owner. */
export function derivedSpecies(date: string, seed: number): SpeciesId {
  const r = (hashStr(date + ':' + seed) % 1000) / 1000;
  // oak-heavy, with pines and birches; palms and maples are rarer
  return r < 0.34 ? 'oak' : r < 0.58 ? 'pine' : r < 0.76 ? 'birch' : r < 0.88 ? 'maple' : 'palm';
}

/** The species a day's tree is drawn as: what was planted, else derived. `ownerId` seeds it. */
export function treeSpecies(date: string, planted: string | null | undefined, ownerId: string): SpeciesId {
  return planted && (SPECIES_IDS as readonly string[]).includes(planted) ? (planted as SpeciesId) : derivedSpecies(date, hashStr(ownerId));
}

// ── Leaves ───────────────────────────────────────────────────────────────────
/** A full tree's pay; blooms (glow 0–4) add one leaf each, at any stage. */
export const LEAVES_FULL_TREE = 10;
/** Pay by stage: a smooth climb, so every session's growth shows in leaves. */
export const LEAVES_BY_STAGE = [1, 3, 5, 7, LEAVES_FULL_TREE] as const;

/**
 * Leaves a day's tree pays: LEAVES_BY_STAGE for how far it grew, plus one per
 * bloom. Any day with focus pays at least one; bare days pay nothing. (It
 * used to jump from 3 to 10 at a full tree, which made the last session of
 * the day worth more than the first three.)
 */
export function leavesForDay(stage: number, glow: number): number {
  const s = Math.max(0, Math.min(4, Math.floor(stage)));
  return LEAVES_BY_STAGE[s] + Math.max(0, Math.min(4, Math.floor(glow)));
}

// ── Layout ───────────────────────────────────────────────────────────────────
export type Tile = [number, number];

export interface PlacedItem {
  /** Stable id for this one object. */
  uid: string;
  item: ItemId;
  /** Where it stands, or null while it waits in storage. */
  at: Tile | null;
}

export interface IslandLayout {
  v: 1;
  /** Every tree's tile, by its day (YYYY-MM-DD). Trees not listed take the next free spot. */
  trees: Record<string, Tile>;
  items: PlacedItem[];
  /** Extra rings of land bought with leaves (0 when absent). Only /expand changes it. */
  expand?: number;
}

export const emptyLayout = (): IslandLayout => ({ v: 1, trees: {}, items: [] });

/** The cabin's tile: always the cabin's. */
export const CABIN_TILE: Tile = [0, 0];
/** How far from the cabin anything may be placed. */
export const MAX_REACH = 40;

const tileKey = (t: Tile) => `${t[0]},${t[1]}`;

/**
 * Checks a layout the owner wants to save against what they own: the same
 * items (no new ones appear by saving), trees only for days they grew, whole
 * tiles within reach, nothing on the cabin, never two things on one tile.
 * Returns a reason, or null when it is fine.
 */
export function layoutProblem(next: IslandLayout, owned: PlacedItem[], treeDates: Set<string>, expansions = 0): string | null {
  if (next.v !== 1) return 'Unknown layout version.';
  if ((next.expand ?? 0) !== expansions) return 'The island’s size only changes by expanding it.';
  const ownedById = new Map(owned.map(o => [o.uid, o.item]));
  if (next.items.length !== owned.length) return 'Items do not match what you own.';
  const seen = new Set<string>();
  const used = new Set<string>([tileKey(CABIN_TILE)]);
  const place = (t: Tile, what: string): string | null => {
    if (!Number.isInteger(t[0]) || !Number.isInteger(t[1])) return `${what} must sit on a whole tile.`;
    if (Math.abs(t[0]) > MAX_REACH || Math.abs(t[1]) > MAX_REACH) return `${what} is out of reach.`;
    const k = tileKey(t);
    if (used.has(k)) return `Two things on tile ${k}.`;
    used.add(k);
    return null;
  };
  for (const it of next.items) {
    if (seen.has(it.uid)) return 'Duplicate item.';
    seen.add(it.uid);
    if (ownedById.get(it.uid) !== it.item) return 'Items do not match what you own.';
    if (it.at) {
      // tile items (paths, water) may sit under nothing else, so they share the same rule
      const p = place(it.at, CATALOG_BY_ID[it.item].name);
      if (p) return p;
    }
  }
  for (const [date, t] of Object.entries(next.trees)) {
    if (!treeDates.has(date)) return `No tree for ${date}.`;
    const p = place(t, 'A tree');
    if (p) return p;
  }
  return null;
}

// ── Size ─────────────────────────────────────────────────────────────────────
/**
 * The island grows by itself as trees are grown (it always fits them), and
 * by one ring of land per expansion bought here. Placing things never widens
 * it: everything goes on land that already exists.
 */
export const MAX_EXPANSIONS = 16;

/** Leaves for the next ring of land: 40, 70, 100, … */
export const expandCost = (level: number) => 40 + level * 30;

export const expansionsOf = (l: IslandLayout) => Math.max(0, Math.min(MAX_EXPANSIONS, Math.floor(l.expand ?? 0)));

// ── Score ────────────────────────────────────────────────────────────────────
export interface ScoreBreakdown {
  total: number;
  /** +2 per grown tree. */
  trees: number;
  /** +25 per species grown (5 species). */
  variety: number;
  /** The leaves' worth of everything placed. */
  decor: number;
  /** +15 per different kind of item placed. */
  kinds: number;
}

/**
 * The island's automatic score: how much has grown, how varied it is, and
 * how much care went into building it. Items in storage don't count.
 */
export function islandScore(trees: { species: string }[], layout: IslandLayout): ScoreBreakdown {
  const placed = layout.items.filter(i => i.at);
  const s: Omit<ScoreBreakdown, 'total'> = {
    trees: trees.length * 2,
    variety: new Set(trees.map(t => t.species)).size * 25,
    decor: placed.reduce((a, i) => a + CATALOG_BY_ID[i.item].cost, 0),
    kinds: new Set(placed.map(i => i.item)).size * 15,
  };
  return { ...s, total: s.trees + s.variety + s.decor + s.kinds };
}

// ── Starter kit ──────────────────────────────────────────────────────────────
/**
 * Islands that grew before building existed already had their landmarks:
 * they keep them, free, where they stood. A path from the cabin door is
 * everyone's to begin with.
 */
export function starterItems(grownDays: number, bestStreak: number): PlacedItem[] {
  const out: PlacedItem[] = [];
  const add = (item: ItemId, at: Tile) => out.push({ uid: `s-${item}-${at[0]}-${at[1]}`, item, at });
  add('path', [0, 1]);
  add('path', [0, 2]);
  add('sign', [1, -1]);
  if (bestStreak >= 3) add('lantern', [1, 2]);
  if (grownDays >= 5) for (const t of [[-2, 0], [-3, 0], [-2, -1], [-3, -1], [-3, 1]] as Tile[]) add('pond', t);
  if (grownDays >= 5) add('rock', [-2, 1]);
  if (grownDays >= 10) add('bench', [3, -1]);
  if (bestStreak >= 7) add('gate', [0, 3]);
  if (grownDays >= 20) add('lantern', [-1, 2]);
  return out;
}

/** ISO week id ("2026-W50") for weekly likes. */
export function weekId(d: Date): string {
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const y = t.getUTCFullYear();
  const w = Math.ceil(((t.getTime() - Date.UTC(y, 0, 1)) / 86400000 + 1) / 7);
  return `${y}-W${String(w).padStart(2, '0')}`;
}
