/**
 * The story of the island.
 *
 * Amagi was a sky archipelago held aloft by the roots of its forests. When
 * people stopped tending them — the Long Quiet — the forests thinned and the
 * islands sank into the clouds, one by one. Mio wakes on the last fragment.
 * Trees here only grow from someone's focused time, and she can't give it to
 * herself. You can. Every session is rain for the roots.
 *
 * Chapters unlock with days grown and streaks, so the story moves exactly as
 * fast as the user's habit does.
 */
import type { MioFace } from '../world/art';

export type Speaker = 'mio' | 'narrator' | 'journal' | 'sora';

export interface Line {
  who: Speaker;
  face?: MioFace;
  text: string;
}

export interface Chapter {
  id: string;
  n: number;
  title: string;
  kanji: string;
  need: { grownDays?: number; bestStreak?: number };
  /** What unlocks it, in words. */
  unlock: string;
  lines: Line[];
}

export const CHAPTERS: Chapter[] = [
  {
    id: 'prologue',
    n: 0,
    title: 'The last island',
    kanji: '序',
    need: {},
    unlock: 'From the start',
    lines: [
      { who: 'narrator', text: 'Above the clouds there were once a hundred floating islands. Their forests held them up.' },
      { who: 'narrator', text: 'Then people stopped tending them. The forests thinned. The islands sank, one by one, into the white.' },
      { who: 'mio', face: 'surprised', text: '…Hello? Is someone there? I can feel it — like a hand on the other side of the ground.' },
      { who: 'mio', face: 'calm', text: 'I’m Mio. I woke up here with a seed pouch, a cabin, and my grandma’s journal. Nobody else.' },
      { who: 'journal', text: '“Trees on Amagi do not drink water. They drink attention. Time given fully, without looking away.”' },
      { who: 'mio', face: 'sad', text: 'I’ve tried. I sit with the seeds for hours, but my mind keeps drifting back to… everything. Nothing grows.' },
      { who: 'mio', face: 'determined', text: 'But you’re focused, aren’t you? If you work — really work — I think the island can feel it.' },
      { who: 'mio', face: 'smile', text: 'Will you help me? Just one session. Let’s see if a seed wakes up.' },
    ],
  },
  {
    id: 'first-sprout',
    n: 1,
    title: 'Rain from nowhere',
    kanji: '雨',
    need: { grownDays: 1 },
    unlock: 'Grow your first tree',
    lines: [
      { who: 'mio', face: 'surprised', text: 'It— it moved. The soil cracked open while you were working. I saw it!' },
      { who: 'mio', face: 'joy', text: 'A sprout! A real one! I’ve been talking to dirt for a week and now there’s a sprout!' },
      { who: 'mio', face: 'calm', text: 'The ground under the cabin stopped trembling, too. For the first time I slept without holding the bedframe.' },
      { who: 'mio', face: 'smile', text: 'So it’s true. Your focus is the rain. …Thank you. Come back tomorrow? I’ll keep it company.' },
    ],
  },
  {
    id: 'journal',
    n: 2,
    title: 'Grandma’s journal',
    kanji: '記',
    need: { grownDays: 3 },
    unlock: 'Grow 3 days',
    lines: [
      { who: 'mio', face: 'calm', text: 'I read more of Grandma’s journal last night, by the window.' },
      { who: 'journal', text: '“A forest is not built in a day. It is built in days. Small ones count the most — they are the ones people skip.”' },
      { who: 'mio', face: 'smile', text: 'She drew little trees in the margins. One for every day she tended the island. Pages and pages of them.' },
      { who: 'mio', face: 'determined', text: 'I started drawing ours too. Three so far. Don’t laugh — they look like broccoli.' },
    ],
  },
  {
    id: 'lantern',
    n: 3,
    title: 'A light that stays',
    kanji: '灯',
    need: { bestStreak: 3 },
    unlock: 'Reach a 3-day streak',
    lines: [
      { who: 'narrator', text: 'Three days in a row. That night, an old stone lantern pushed up through the grass by the path — and lit itself.' },
      { who: 'mio', face: 'surprised', text: 'Grandma wrote about these! They only light when someone keeps coming back. Not once — again and again.' },
      { who: 'mio', face: 'sad', text: 'She said the lanterns went out across Amagi long before the islands fell. That’s how people knew.' },
      { who: 'mio', face: 'smile', text: 'Ours is on now. I can see the whole path from the cabin. It feels like… someone is home.' },
    ],
  },
  {
    id: 'pond',
    n: 4,
    title: 'Sora’s reflection',
    kanji: '池',
    need: { grownDays: 5 },
    unlock: 'Grow 5 days',
    lines: [
      { who: 'narrator', text: 'Roots run deep enough now to find water. A pond opens beside the cabin, still as glass.' },
      { who: 'mio', face: 'calm', text: 'I looked into it this morning and for a second I saw a boy behind me. Messy hair. Paper cranes on his bag.' },
      { who: 'mio', face: 'surprised', text: 'Sora. My brother. I remember now — he left on the last glider to find the other islands, before ours started sinking.' },
      { who: 'mio', face: 'sad', text: 'He promised he’d send a crane when he found somewhere safe. I waited at the edge every evening. It never came.' },
      { who: 'mio', face: 'determined', text: 'But if the island keeps rising… maybe a crane could find us. Maybe he’s still looking.' },
    ],
  },
  {
    id: 'gate',
    n: 5,
    title: 'The gate in the clouds',
    kanji: '門',
    need: { bestStreak: 7 },
    unlock: 'Reach a 7-day streak',
    lines: [
      { who: 'narrator', text: 'Seven days without a break. A gate rises at the end of the path, facing the open sky.' },
      { who: 'mio', face: 'surprised', text: 'There’s nothing behind it. Just clouds. But when the wind blows through it, I can hear… voices?' },
      { who: 'journal', text: '“The gates join islands whose keepers do not give up. Steady hearts find each other.”' },
      { who: 'mio', face: 'determined', text: 'Other islands. Other keepers. If they’re out there, they’re growing forests too. We’re not the only ones!' },
      { who: 'mio', face: 'smile', text: 'You have friends, right? If they grow trees with you, maybe their islands will drift close enough to see.' },
    ],
  },
  {
    id: 'quiet',
    n: 6,
    title: 'What the Quiet took',
    kanji: '静',
    need: { grownDays: 10 },
    unlock: 'Grow 10 days',
    lines: [
      { who: 'mio', face: 'calm', text: 'Can I tell you how it happened? I’ve never said it out loud.' },
      { who: 'mio', face: 'sad', text: 'Nobody decided to stop caring for the forests. Everyone was just… busy. Busy with a hundred small things that felt urgent.' },
      { who: 'mio', face: 'sad', text: 'An hour here. A distraction there. The trees didn’t die all at once. They just stopped being given anyone’s whole attention.' },
      { who: 'mio', face: 'calm', text: 'Grandma called it the Long Quiet. Not loud, not dramatic. That’s why nobody noticed until the ground tilted.' },
      { who: 'mio', face: 'determined', text: 'So when you sit down and focus — even for fifteen minutes — you’re doing the one thing the whole world forgot how to do.' },
    ],
  },
  {
    id: 'answer',
    n: 7,
    title: 'Someone answers',
    kanji: '応',
    need: { grownDays: 20 },
    unlock: 'Grow 20 days',
    lines: [
      { who: 'narrator', text: 'Twenty days. A second lantern lights at the gate. Far off in the clouds, very faint, another light blinks back.' },
      { who: 'mio', face: 'surprised', text: 'Did you see that?! Over there — no, left — it blinked! Twice! That’s an answer!' },
      { who: 'mio', face: 'joy', text: 'Someone else is keeping an island alive. Someone else is doing this too!' },
      { who: 'mio', face: 'smile', text: 'I lit ours three times back. I don’t know if they understood. I think they did.' },
    ],
  },
  {
    id: 'crane',
    n: 8,
    title: 'A paper crane',
    kanji: '鶴',
    need: { grownDays: 30 },
    unlock: 'Grow 30 days',
    lines: [
      { who: 'narrator', text: 'On the thirtieth morning, something white tumbles out of the clouds and lands in the pond. A paper crane, soaked through.' },
      { who: 'mio', face: 'surprised', text: '…It’s his folding. The wings are uneven. He always did the left one wrong.' },
      { who: 'sora', text: '“Mio — if this reaches you, the islands are rising again. Someone out here is growing forests. Hold on. I’m coming.”' },
      { who: 'mio', face: 'joy', text: 'He’s alive. He’s ALIVE. And he said the islands are rising — that’s us. That’s you!' },
      { who: 'mio', face: 'smile', text: 'I don’t know how to thank you. So I’ll just keep watering. Same time tomorrow, keeper?' },
    ],
  },
  {
    id: 'next',
    n: 9,
    title: 'Toward the next island',
    kanji: '続',
    need: { grownDays: 50 },
    unlock: 'Grow 50 days',
    lines: [
      { who: 'mio', face: 'calm', text: 'Fifty days. I counted them twice in the journal to be sure.' },
      { who: 'mio', face: 'smile', text: 'The island is twice as big as when I woke up. There are birds now. Birds! They came from somewhere.' },
      { who: 'mio', face: 'determined', text: 'Sora’s cranes keep coming, a little drier each time. He’s getting closer. The gate hums at night.' },
      { who: 'narrator', text: 'To be continued — the story grows with your forest.' },
    ],
  },
];

export interface StoryProgress {
  grownDays: number;
  bestStreak: number;
}

export function chapterUnlocked(c: Chapter, p: StoryProgress) {
  return (c.need.grownDays ?? 0) <= p.grownDays && (c.need.bestStreak ?? 0) <= p.bestStreak;
}

// ── Seen chapters (per user, this device) ────────────────────────────────────
const key = (userId: string) => `ff-story-seen:${userId}`;

export function seenChapters(userId: string): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(key(userId)) ?? '[]') as string[]);
  } catch {
    return new Set();
  }
}

export function markSeen(userId: string, id: string) {
  const s = seenChapters(userId);
  s.add(id);
  try {
    localStorage.setItem(key(userId), JSON.stringify([...s]));
  } catch {
    /* private mode — she'll just tell it again */
  }
}

// ── What Mio says right now ──────────────────────────────────────────────────
export interface MoodInput {
  hour: number;
  todaySessions: number;
  todayStage: number;
  streak: number;
  wiltedYesterday: boolean;
  focusing: boolean;
}

/** One line of small talk for the HUD, picked from the day's state. */
export function mioLine(m: MoodInput, salt = 0): Line {
  const pick = (arr: Line[]) => arr[(salt + m.todaySessions + m.hour) % arr.length];
  if (m.focusing)
    return pick([
      { who: 'mio', face: 'calm', text: 'I’ll water, you work. Don’t mind me.' },
      { who: 'mio', face: 'smile', text: 'I can feel the roots drinking. Keep going.' },
      { who: 'mio', face: 'determined', text: 'Shh. I’m being very quiet. Very, very quiet.' },
    ]);
  if (m.wiltedYesterday && m.todaySessions === 0)
    return pick([
      { who: 'mio', face: 'sad', text: 'The ground shook a little last night… It’s okay. Grandma said a forest isn’t a straight line.' },
      { who: 'mio', face: 'calm', text: 'One tree wilted. I sat with it for a while. Shall we plant a new one?' },
    ]);
  if (m.todayStage >= 4)
    return pick([
      { who: 'mio', face: 'joy', text: 'Look at it! A whole tree, in one day. The island feels steadier already.' },
      { who: 'mio', face: 'smile', text: 'Today’s tree is done. Anything more makes it bloom — no pressure!' },
    ]);
  if (m.todaySessions > 0)
    return pick([
      { who: 'mio', face: 'smile', text: 'It’s getting taller. I keep checking on it every few minutes. Is that weird?' },
      { who: 'mio', face: 'determined', text: 'Halfway there! One more session and I think it’ll reach the cabin roof.' },
    ]);
  if (m.hour >= 21 || m.hour < 5)
    return pick([
      { who: 'mio', face: 'calm', text: 'The fireflies are out. One short session before bed? I’ll stay up with you.' },
      { who: 'mio', face: 'calm', text: 'It’s late. Even a small session counts — the roots don’t mind the dark.' },
    ]);
  if (m.hour < 12)
    return pick([
      { who: 'mio', face: 'smile', text: 'Morning! The soil’s still warm from yesterday. Shall we plant?' },
      { who: 'mio', face: 'determined', text: 'I made tea and found the good watering can. Ready when you are.' },
    ]);
  if (m.streak >= 3)
    return pick([{ who: 'mio', face: 'smile', text: `${m.streak} days in a row… the lantern’s glowing brighter than ever.` }]);
  return pick([
    { who: 'mio', face: 'smile', text: 'Today’s plot is ready. Pick a seed and I’ll dig the hole.' },
    { who: 'mio', face: 'calm', text: 'The wind’s calm today. Good weather for focusing.' },
  ]);
}

/** Short cheers when today's tree reaches a new stage mid-session. */
export const STAGE_CHEERS: Record<number, Line> = {
  1: { who: 'mio', face: 'joy', text: 'It sprouted! …Sorry. Quiet. Keep going.' },
  2: { who: 'mio', face: 'joy', text: 'A sapling! It has branches now!' },
  3: { who: 'mio', face: 'surprised', text: 'It’s taller than me…!' },
  4: { who: 'mio', face: 'joy', text: 'A full tree!! You did it!' },
};

export const SPEAKER_NAMES: Record<Speaker, { name: string; jp: string }> = {
  mio: { name: 'Mio', jp: 'ミオ' },
  narrator: { name: '', jp: '' },
  journal: { name: 'Grandma’s journal', jp: '日記' },
  sora: { name: 'Sora', jp: 'ソラ' },
};
