/**
 * The story's gates and gifts, shared word for word by the API, the client
 * and the client's dev mock (no imports, erasable syntax only).
 *
 * A chapter opens by days grown (never by streak: missing a day must never
 * lock anyone out of the story). Reading one pays leaves, and some leave a
 * keepsake on the island. The server pays only for chapters whose days the
 * keeper has really grown, whatever a client claims to have read.
 */
import type { ItemId } from './island';

/** Days grown each chapter needs, by chapter id. */
export const CHAPTER_DAYS: Record<string, number> = {
  prologue: 0,
  'first-sprout': 1,
  journal: 3,
  lantern: 4,
  pond: 5,
  gate: 7,
  quiet: 10,
  answer: 20,
  crane: 30,
  next: 50,
  'torn-pages': 60,
  murmur: 65,
  lamplighters: 75,
  homecoming: 90,
  driftfolk: 105,
  buried: 120,
  wardens: 150,
  oath: 165,
  fog: 180,
  'mio-roots': 210,
  map: 240,
  'long-night': 270,
  voyage: 300,
  stillpoint: 365,
};

export interface ChapterGift {
  leaves: number;
  keepsake?: ItemId;
}

/** What reading each chapter gives. Bigger the further into the story. */
export const CHAPTER_GIFTS: Record<string, ChapterGift> = {
  prologue: { leaves: 5 },
  'first-sprout': { leaves: 5 },
  journal: { leaves: 8, keepsake: 'chair' },
  lantern: { leaves: 8 },
  pond: { leaves: 10 },
  gate: { leaves: 10 },
  quiet: { leaves: 12 },
  answer: { leaves: 15 },
  crane: { leaves: 20, keepsake: 'crane' },
  next: { leaves: 25 },
  'torn-pages': { leaves: 25 },
  murmur: { leaves: 25 },
  lamplighters: { leaves: 30 },
  homecoming: { leaves: 30, keepsake: 'mailbox' },
  driftfolk: { leaves: 30, keepsake: 'flag' },
  buried: { leaves: 35 },
  wardens: { leaves: 35 },
  oath: { leaves: 40 },
  fog: { leaves: 40 },
  'mio-roots': { leaves: 45 },
  map: { leaves: 45 },
  'long-night': { leaves: 50 },
  voyage: { leaves: 50 },
  stillpoint: { leaves: 100, keepsake: 'sapling' },
};

/** The chapters a keeper has read that their days grown really unlock. */
export function honestChapters(seen: readonly string[], grownDays: number): string[] {
  return seen.filter((id) => CHAPTER_DAYS[id] !== undefined && CHAPTER_DAYS[id] <= grownDays);
}

/** Leaves the story has paid so far. */
export function storyLeaves(seen: readonly string[], grownDays: number): number {
  return honestChapters(seen, grownDays).reduce((a, id) => a + (CHAPTER_GIFTS[id]?.leaves ?? 0), 0);
}

/** Keepsakes the story has given so far. */
export function storyKeepsakes(seen: readonly string[], grownDays: number): ItemId[] {
  return honestChapters(seen, grownDays)
    .map((id) => CHAPTER_GIFTS[id]?.keepsake)
    .filter((k): k is ItemId => !!k);
}
