/**
 * The story of the island.
 *
 * Amagi was a sky archipelago held aloft by the roots of its forests. When
 * people stopped tending them — the Long Quiet — the forests thinned and the
 * islands died, one by one: grey, bare, sunk in the cloud. They are still
 * out there. Mio's is the last one alive.
 * Trees here only grow from someone's focused time, and she can't give it to
 * herself. You can. Every session is rain for the roots.
 *
 * The sky: the dead islands drift around yours, and only the story brings one
 * back: "roots talk to roots, even through cloud". Each one wakes when a
 * chapter says it does, never sooner (see world/islets).
 *
 * Building: every tree drops leaves, and the island trades leaves for
 * lanterns, ponds, gates and more. Mio and the keeper rebuild it together,
 * and keepers on other islands can visit and leave a like.
 *
 * Pacing: a chapter needs its goal (days grown, a streak) AND a finished focus
 * session since the last chapter was read. So the story is told one chapter
 * at a time, each one a reward for sitting down to focus, never a binge.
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
    need: {},
    unlock: 'From the start',
    lines: [
      { who: 'narrator', text: 'Above the clouds there were once a hundred floating islands. Their forests held them up.' },
      { who: 'narrator', text: 'Then people stopped paying attention to them. The forests thinned, and one by one the islands went grey and sank into the white.' },
      { who: 'mio', face: 'surprised', text: '…Hello? Someone’s there. I can feel you, like warmth coming up through the ground.' },
      { who: 'mio', face: 'calm', text: 'I’m Mio. This is the last island still alive. All those grey ones out there… they died a long time ago. And trees here don’t drink water.' },
      { who: 'journal', text: '“Trees on Amagi drink attention. Time given fully, without looking away.”' },
      { who: 'mio', face: 'determined', text: 'I can never sit still long enough for them. But you can. Focus with me for five seconds, and watch.' },
    ],
  },
  {
    id: 'first-sprout',
    n: 1,
    title: 'Rain from nowhere',
    need: { grownDays: 1 },
    unlock: 'Grow your first tree',
    lines: [
      { who: 'mio', face: 'surprised', text: 'It— it moved. The soil cracked open while you were working. I saw it!' },
      { who: 'mio', face: 'joy', text: 'A sprout! A real one! I’ve been talking to dirt for a week and now there’s a sprout!' },
      { who: 'mio', face: 'calm', text: 'The ground under the cabin stopped trembling, too. For the first time I slept without holding the bedframe.' },
      { who: 'mio', face: 'surprised', text: 'Oh — it dropped something. A leaf, but it’s warm, and it hums a little when I hold it.' },
      { who: 'journal', text: '“Keeper’s leaves. Every tree gives them back for the time it was given. The island will trade them for anything a home needs.”' },
      { who: 'mio', face: 'determined', text: 'Anything a home needs… Paths. Lanterns. A bench to sit on. We could rebuild this place, you and me.' },
      { who: 'mio', face: 'smile', text: 'Your focus is the rain, and the leaves are how we build. …Thank you. Come back tomorrow? I’ll keep it company.' },
    ],
  },
  {
    id: 'journal',
    n: 2,
    title: 'Grandma’s journal',
    need: { grownDays: 3 },
    unlock: 'Grow 3 days',
    lines: [
      { who: 'mio', face: 'calm', text: 'I read more of Grandma’s journal last night, by the window.' },
      { who: 'journal', text: '“A forest is not built in a day. It is built in days. Small ones count the most — they are the ones people skip.”' },
      { who: 'mio', face: 'smile', text: 'She drew little trees in the margins. One for every day she tended the island. Pages and pages of them.' },
      { who: 'mio', face: 'determined', text: 'I started drawing ours too. Three so far. Don’t laugh — they look like broccoli.' },
      { who: 'mio', face: 'surprised', text: 'Wait. Look out past the edge. That grey island… is that grass? It was bare stone yesterday!' },
      { who: 'journal', text: '“Roots talk to roots, even through cloud. Wake one island, and its neighbours stir.”' },
    ],
  },
  {
    id: 'lantern',
    n: 3,
    title: 'A light that stays',
    need: { bestStreak: 3 },
    unlock: 'Reach a 3-day streak',
    lines: [
      { who: 'narrator', text: 'Three days in a row. Mio has Grandma’s journal open at a page of stone lanterns, drawn with great care.' },
      { who: 'mio', face: 'surprised', text: 'She built these! They only stay lit while someone keeps coming back. Not once — again and again.' },
      { who: 'mio', face: 'sad', text: 'She said the lanterns went out across Amagi long before the islands fell. That’s how people knew.' },
      { who: 'mio', face: 'smile', text: 'Let’s build one by the path, with the leaves. Then anyone out there in the clouds can see… someone is home.' },
    ],
  },
  {
    id: 'pond',
    n: 4,
    title: 'Sora’s reflection',
    need: { grownDays: 5 },
    unlock: 'Grow 5 days',
    lines: [
      { who: 'narrator', text: 'Roots run deep enough now to find water. Wherever you dig a pond, it fills, still as glass.' },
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
    need: { bestStreak: 7 },
    unlock: 'Reach a 7-day streak',
    lines: [
      { who: 'narrator', text: 'Seven days without a break. The last pages of the journal show a gate at the end of a path, facing the open sky.' },
      { who: 'mio', face: 'surprised', text: 'She wrote “sky gate” under it. Nothing behind it but clouds… yet when the wind blows through the drawing, I swear I hear voices.' },
      { who: 'journal', text: '“The gates join islands whose keepers do not give up. Steady hearts find each other.”' },
      { who: 'mio', face: 'determined', text: 'Other islands. Other keepers. If they’re out there, they’re growing forests too. We’re not the only ones!' },
      { who: 'mio', face: 'smile', text: 'You have friends, right? If they grow trees with you, their islands drift close enough to visit. Let’s make ours worth the trip.' },
    ],
  },
  {
    id: 'quiet',
    n: 6,
    title: 'What the Quiet took',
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
    need: { grownDays: 20 },
    unlock: 'Grow 20 days',
    lines: [
      { who: 'narrator', text: 'Twenty days. Mio lights every lantern on the island at once. Far off in the clouds, very faint, another light blinks back.' },
      { who: 'mio', face: 'surprised', text: 'Did you see that?! Over there — no, left — it blinked! Twice! That’s an answer!' },
      { who: 'mio', face: 'joy', text: 'Someone else is keeping an island alive. Someone else is doing this too!' },
      { who: 'mio', face: 'smile', text: 'I lit ours three times back. I don’t know if they understood. I think they did.' },
    ],
  },
  {
    id: 'crane',
    n: 8,
    title: 'A paper crane',
    need: { grownDays: 30 },
    unlock: 'Grow 30 days',
    lines: [
      { who: 'narrator', text: 'On the thirtieth morning, something white tumbles out of the clouds and lands in the pond. A paper crane, soaked through.' },
      { who: 'mio', face: 'surprised', text: '…It’s his folding. The wings are uneven. He always did the left one wrong.' },
      { who: 'sora', text: '“Mio — if this reaches you, the islands are rising again. Someone out here is growing forests. Hold on. I’m coming.”' },
      { who: 'mio', face: 'joy', text: 'He’s alive. He’s ALIVE. And he sees them rising too — every green one out there. That’s us. That’s you!' },
      { who: 'mio', face: 'smile', text: 'I don’t know how to thank you. So I’ll just keep watering. Same time tomorrow, keeper?' },
    ],
  },
  {
    id: 'next',
    n: 9,
    title: 'Toward the next island',
    need: { grownDays: 50 },
    unlock: 'Grow 50 days',
    lines: [
      { who: 'mio', face: 'calm', text: 'Fifty days. I counted them twice in the journal to be sure.' },
      { who: 'mio', face: 'smile', text: 'I used to count the grey islands to fall asleep. Now I count the green ones. I keep losing my place.' },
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

/**
 * How far someone's story has likely got, from their progress alone (for
 * islands we visit, whose save is on their own device): chapters in a row
 * whose goal they have met.
 */
export function chaptersReached(p: StoryProgress) {
  const k = CHAPTERS.findIndex(c => !chapterUnlocked(c, p));
  return k < 0 ? CHAPTERS.length : k;
}

// The save (seen chapters, tutorial, the focus gate) lives in ./save so the
// session engine can open the gate without loading the whole script.
export { STORY_EVENT, loadSave, markSeen, markTutorialDone, noteFocusSession, type StorySave } from './save';
import type { StorySave } from './save';

export type ChapterState = 'read' | 'ready' | 'after-session' | 'locked';

/**
 * Where a chapter stands. Chapters are read in order; the first unread one is
 * 'ready' once its goal is met and a session has been finished since the last
 * chapter ('after-session' until then). The prologue needs no session.
 */
export function chapterState(c: Chapter, p: StoryProgress, save: StorySave): ChapterState {
  if (save.seen.includes(c.id)) return 'read';
  const next = CHAPTERS.find(x => !save.seen.includes(x.id));
  if (!chapterUnlocked(c, p) || next?.id !== c.id) return 'locked';
  return c.n === 0 || save.focusSinceRead > 0 ? 'ready' : 'after-session';
}

// ── What Mio says right now ──────────────────────────────────────────────────
export interface MoodInput {
  hour: number;
  todaySessions: number;
  todayStage: number;
  streak: number;
  wiltedYesterday: boolean;
  focusing: boolean;
  /** The next chapter will wake one of the grey islands a little. */
  stirring: boolean;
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
  if (m.stirring && salt % 2 === 0)
    return {
      who: 'mio',
      face: 'surprised',
      text: 'One of the grey islands creaked last night, like something turning over in its sleep. Keep going. I think it hears us.',
    };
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

/** The tutorial, around the hold-to-focus demo. */
export const TUTORIAL = {
  hint: { who: 'mio', face: 'determined', text: 'Press and hold. That’s you, focusing. Let go and it stops.' } as Line,
  paused: { who: 'mio', face: 'surprised', text: 'It stopped! See? It only grows while you’re here.' } as Line,
  growing: { who: 'mio', face: 'joy', text: 'It’s drinking it in… keep holding!' } as Line,
  outro: [
    { who: 'mio', face: 'joy', text: 'A sapling! From five seconds of you!' },
    { who: 'mio', face: 'calm', text: 'That was sped up, though. For real, every 25 minutes of focus grows the tree one stage: seed, sprout, sapling, young tree, full tree.' },
    { who: 'mio', face: 'determined', text: 'And it only grows while you stay. Leave the app mid-session and it stops drinking.' },
    { who: 'mio', face: 'smile', text: 'Four sessions make a full tree for the day, and every tree holds the island up a little more.' },
    { who: 'mio', face: 'calm', text: 'Here, Grandma’s cheat sheet. It’s all on there if you forget. Now, shall we plant a real one?' },
  ] as Line[],
};

export const SPEAKER_NAMES: Record<Speaker, { name: string }> = {
  mio: { name: 'Mio' },
  narrator: { name: '' },
  journal: { name: 'Grandma’s journal' },
  sora: { name: 'Sora' },
};
