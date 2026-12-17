/**
 * The story save, per user and device: chapters read, whether the first-seed
 * lesson is done, and focus sessions finished since the last new chapter
 * (the gate that paces the story). Kept apart from the script itself so the
 * session engine can open the gate without pulling every chapter into the
 * main bundle.
 */
export interface StorySave {
  /** Chapter ids read at least once. */
  seen: string[];
  /** The hands-on "focus for five seconds" lesson after the prologue. */
  tutorialDone: boolean;
  /** Focus sessions finished since the last new chapter was read. */
  focusSinceRead: number;
}

const saveKey = (userId: string) => `ff-story:${userId}`;
const legacyKey = (userId: string) => `ff-story-seen:${userId}`;
const EMPTY: StorySave = { seen: [], tutorialDone: false, focusSinceRead: 0 };
/** Fired on window whenever a save changes, so every useStory() re-reads it. */
export const STORY_EVENT = 'ff-story';

export function loadSave(userId: string): StorySave {
  try {
    const raw = localStorage.getItem(saveKey(userId));
    if (raw) return { ...EMPTY, ...(JSON.parse(raw) as Partial<StorySave>) };
    // Saves from before pacing only listed seen chapters: anyone who saw the
    // prologue then already knows how growing works.
    const seen = JSON.parse(localStorage.getItem(legacyKey(userId)) ?? '[]') as string[];
    return { ...EMPTY, seen, tutorialDone: seen.includes('prologue') };
  } catch {
    return { ...EMPTY };
  }
}

function updateSave(userId: string, change: (s: StorySave) => StorySave) {
  try {
    localStorage.setItem(saveKey(userId), JSON.stringify(change(loadSave(userId))));
  } catch {
    /* private mode: she'll just tell it again */
  }
  window.dispatchEvent(new Event(STORY_EVENT));
}

/**
 * Fold the account's copy of the story into this device's: every chapter read
 * anywhere counts as read here. Returns whether this device knew something
 * the account didn't (so it should be sent back).
 */
export function mergeIntoLocal(userId: string, server: Partial<StorySave> | null | undefined): boolean {
  const local = loadSave(userId);
  if (!server) return local.seen.length > 0 || local.tutorialDone;
  const seen = [...new Set([...local.seen, ...(server.seen ?? [])])];
  const merged: StorySave = {
    seen,
    tutorialDone: local.tutorialDone || !!server.tutorialDone,
    focusSinceRead: Math.max(local.focusSinceRead, server.focusSinceRead ?? 0),
  };
  const changed = seen.length !== local.seen.length || merged.tutorialDone !== local.tutorialDone || merged.focusSinceRead !== local.focusSinceRead;
  if (changed) updateSave(userId, () => merged);
  return local.seen.some(id => !(server.seen ?? []).includes(id)) || (local.tutorialDone && !server.tutorialDone);
}

/** A chapter was read. Only a first reading resets the focus gate; replays are free. */
export const markSeen = (userId: string, id: string) =>
  updateSave(userId, s => (s.seen.includes(id) ? s : { ...s, seen: [...s.seen, id], focusSinceRead: 0 }));

export const markTutorialDone = (userId: string) => updateSave(userId, s => ({ ...s, tutorialDone: true }));

/** Called when a focus session completes: it opens the gate to the next chapter. */
export const noteFocusSession = (userId: string) => updateSave(userId, s => ({ ...s, focusSinceRead: s.focusSinceRead + 1 }));

/** Forget everything (dev demo reset): the prologue and the lesson play again. */
export function resetStory(userId: string) {
  try {
    localStorage.removeItem(saveKey(userId));
    localStorage.removeItem(legacyKey(userId));
  } catch {
    /* nothing saved */
  }
  window.dispatchEvent(new Event(STORY_EVENT));
}
