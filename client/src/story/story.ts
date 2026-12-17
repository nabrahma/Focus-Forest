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
 * The lore, in three books (a year of focus):
 *  I   The last island (days 0–50): Mio, Grandma's journal, the Long Quiet,
 *      Sora's cranes, a light that answers.
 *  II  The Murmur (60–150): twelve pages cut from every journal; the Murmur,
 *      the voice that says "later"; Old Teru and the Lamplighters; Captain
 *      Wren and the Driftfolk; the root under the cabin; the Nine Rootwardens
 *      who planted the Heartwood, and Ves, the tenth, who became the Murmur.
 *  III The Heartwood (streak 30 – day 365): the oath ("One thing, wholly.
 *      Then the next."), the fog wall, Mio is the Heartwood's last seed, the
 *      map to the Stillpoint, the voyage, and Ves met with attention, not a
 *      fight. Every island wakes. Book IV: the islands past the horizon.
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
import { CHAPTER_DAYS, CHAPTER_GIFTS } from '../../../src/shared/story';
export { CHAPTER_GIFTS };

export type Speaker = 'mio' | 'narrator' | 'journal' | 'sora' | 'wren' | 'murmur';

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
  // ── Book I · The last island ──────────────────────────────────────────────
  {
    id: 'prologue',
    n: 0,
    title: 'The last island',
    need: { grownDays: CHAPTER_DAYS['prologue'] },
    unlock: 'Finish your first session',
    lines: [
      { who: 'narrator', text: 'Above the clouds there were once a hundred floating islands. Their forests held them up.' },
      { who: 'narrator', text: 'Then people stopped paying attention to them. The forests thinned, and one by one the islands went grey and sank into the white.' },
      { who: 'mio', face: 'surprised', text: '…Did you feel that? The ground went warm while you were working. Like sun coming up through the soil.' },
      { who: 'mio', face: 'calm', text: 'I’m Mio. This is the last island still alive. All those grey ones out there died a long time ago. At least, that’s what everyone says. Trees here don’t drink water.' },
      { who: 'journal', text: '“Trees on Amagi drink attention. Time given fully, without looking away.”' },
      { who: 'mio', face: 'determined', text: 'I can never sit still long enough for them. But you can. You just did. Look at your seed.' },
    ],
  },
  {
    id: 'first-sprout',
    n: 1,
    title: 'Rain from nowhere',
    need: { grownDays: CHAPTER_DAYS['first-sprout'] },
    unlock: 'Grow your first tree',
    lines: [
      { who: 'mio', face: 'surprised', text: 'It— it moved. The soil cracked open while you were working. I saw it!' },
      { who: 'mio', face: 'joy', text: 'A sprout! A real one! I’ve been talking to dirt for a week and now there’s a sprout!' },
      { who: 'mio', face: 'calm', text: 'The ground under the cabin stopped trembling, too. For the first time I slept without holding the bedframe.' },
      { who: 'mio', face: 'surprised', text: 'Oh — it dropped something. A leaf, but it’s warm, and it hums a little when I hold it.' },
      { who: 'journal', text: '“Keeper’s leaves. Every tree gives them back for the time it was given. The island will trade them for anything a home needs.”' },
      { who: 'mio', face: 'determined', text: 'Anything a home needs… Paths. Lanterns. A bench to sit on. We could rebuild this place, you and me.' },
      { who: 'mio', face: 'smile', text: 'The soil is wet, and nobody watered it. That was you.' },
    ],
  },
  {
    id: 'journal',
    n: 2,
    title: 'Grandma’s journal',
    need: { grownDays: CHAPTER_DAYS['journal'] },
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
    need: { grownDays: CHAPTER_DAYS['lantern'] },
    unlock: 'Grow 4 days',
    lines: [
      { who: 'narrator', text: 'Mio has Grandma’s journal open at a page of stone lanterns, drawn with great care.' },
      { who: 'mio', face: 'surprised', text: 'She built these! They only stay lit while someone keeps coming back. Not once — again and again.' },
      { who: 'mio', face: 'sad', text: 'She said the lanterns went out across Amagi long before the islands fell. That’s how people knew.' },
      { who: 'mio', face: 'smile', text: 'Let’s build one by the path, with the leaves. Then anyone out there in the clouds can see… someone is home.' },
    ],
  },
  {
    id: 'pond',
    n: 4,
    title: 'Sora’s reflection',
    need: { grownDays: CHAPTER_DAYS['pond'] },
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
    need: { grownDays: CHAPTER_DAYS['gate'] },
    unlock: 'Grow 7 days',
    lines: [
      { who: 'narrator', text: 'The last pages of the journal show a gate at the end of a path, facing the open sky.' },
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
    need: { grownDays: CHAPTER_DAYS['quiet'] },
    unlock: 'Grow 10 days',
    lines: [
      { who: 'mio', face: 'calm', text: 'Can I tell you how it happened? I’ve never said it out loud.' },
      { who: 'mio', face: 'sad', text: 'Nobody decided to stop caring for the forests. Everyone was just… busy. Busy with a hundred small things that felt urgent.' },
      { who: 'mio', face: 'sad', text: 'An hour here. A distraction there. The trees didn’t die all at once. They just stopped being given anyone’s whole attention.' },
      { who: 'mio', face: 'calm', text: 'Grandma called it the Long Quiet. Not loud, not dramatic. That’s why nobody noticed until the ground tilted.' },
      { who: 'mio', face: 'determined', text: 'Fifteen minutes of one thing. It sounds small. It’s the thing we all stopped doing.' },
    ],
  },
  {
    id: 'answer',
    n: 7,
    title: 'Someone answers',
    need: { grownDays: CHAPTER_DAYS['answer'] },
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
    need: { grownDays: CHAPTER_DAYS['crane'] },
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
    need: { grownDays: CHAPTER_DAYS['next'] },
    unlock: 'Grow 50 days',
    lines: [
      { who: 'mio', face: 'calm', text: 'Fifty days. I counted them twice in the journal to be sure.' },
      { who: 'mio', face: 'smile', text: 'I used to count the grey islands to fall asleep. Now I count the green ones. I keep losing my place.' },
      { who: 'mio', face: 'determined', text: 'Sora’s cranes keep coming, a little drier each time. He’s getting closer. The gate hums at night.' },
      { who: 'narrator', text: 'That night the wind changes, and somewhere in the cabin Grandma’s journal falls open on its own.' },
    ],
  },

  // ── Book II · The Murmur ──────────────────────────────────────────────────
  {
    id: 'torn-pages',
    n: 10,
    title: 'The torn pages',
    need: { grownDays: CHAPTER_DAYS['torn-pages'] },
    unlock: 'Grow 60 days',
    lines: [
      { who: 'narrator', text: 'Sixty days. A storm rattles the shutters, and Grandma’s journal lies open on the floor, at a page that isn’t there.' },
      { who: 'mio', face: 'surprised', text: 'Look at the spine. Twelve pages, cut out with a blade. Clean. Someone didn’t want these read.' },
      { who: 'mio', face: 'calm', text: 'Sora wrote that every journal he found on the sunken islands was the same. Same twelve pages. Gone.' },
      { who: 'journal', text: '“What we did in those years, we did so it could never be undone. Do not look for the pages. — H.”' },
      { who: 'mio', face: 'determined', text: 'H. Grandma’s name was Hiyo. She cut them out herself.' },
      { who: 'mio', face: 'smile', text: 'So, obviously, we’re going to find them.' },
    ],
  },
  {
    id: 'murmur',
    n: 11,
    title: 'The voice that says wait',
    need: { grownDays: CHAPTER_DAYS['murmur'] },
    unlock: 'Grow 65 days',
    lines: [
      { who: 'narrator', text: 'That night the fog rolls in thicker than Mio has ever seen it, and it is not silent.' },
      { who: 'murmur', text: '…you missed a day last month, didn’t you? Then it’s spoiled already. Why start again now? Wait until you can do it properly. Wait for a perfect day…' },
      { who: 'mio', face: 'sad', text: 'Did you hear that? It sounds like my own voice when I’m tired. It sounds so reasonable.' },
      { who: 'journal', text: '“The Quiet was no accident. It had a voice. It never told anyone to stop. It told them to wait for a better day, and the better day never came.”' },
      { who: 'mio', face: 'calm', text: 'It isn’t rest it wants. Grandma rested every seventh day, and her trees grew anyway. Rest is roots.' },
      { who: 'mio', face: 'determined', text: 'It wants you to believe one missed day spoils everything. That’s how it took the islands. Not with tiredness. With “what’s the point now”.' },
      { who: 'mio', face: 'calm', text: 'It waited a long time to speak. I don’t think it was scared. I think it was patient.' },
    ],
  },
  {
    id: 'lamplighters',
    n: 12,
    title: 'The Lamplighters',
    need: { grownDays: CHAPTER_DAYS['lamplighters'] },
    unlock: 'Grow 75 days',
    lines: [
      { who: 'narrator', text: 'The far light has blinked every night for weeks. Tonight Mio cracks it with Grandma’s lantern chart. It’s words.' },
      { who: 'mio', face: 'surprised', text: '“STILL. HERE. KEEPER. TERU.” Teru! Grandma wrote about him. Old Teru of the Lamplighters!' },
      { who: 'mio', face: 'calm', text: 'When the Quiet came, the Lamplighters swore to keep one lantern burning on every island they could reach, for as long as it took. Most of them… didn’t make it.' },
      { who: 'narrator', text: 'Then, one by one, far across the White, three more lights blink on.' },
      { who: 'mio', face: 'joy', text: 'Four lights. They’ve been lit for years, with no one looking.' },
    ],
  },
  {
    id: 'homecoming',
    n: 13,
    title: 'One tree short of the cabin',
    need: { grownDays: CHAPTER_DAYS['homecoming'] },
    unlock: 'Grow 90 days',
    lines: [
      { who: 'narrator', text: 'Ninety days. A glider with sails sewn from old flour sacks skids across the meadow and stops one tree short of the cabin.' },
      { who: 'sora', text: 'Mio! The island… it’s GREEN. Your cranes said it was holding on. You didn’t say it was this.' },
      { who: 'mio', face: 'joy', text: 'SORA! You idiot! Three years! And you folded the left wing wrong on every single crane!' },
      { who: 'sora', text: 'On purpose. So you’d know they were really from me.' },
      { who: 'sora', text: 'I’ve been flying with the Driftfolk. Mio, the sunken islands aren’t all gone. Deep in the White, some of their roots still have a heartbeat. I’ve heard them.' },
    ],
  },
  {
    id: 'driftfolk',
    n: 14,
    title: 'The Driftfolk',
    need: { grownDays: CHAPTER_DAYS['driftfolk'] },
    unlock: 'Grow 105 days',
    lines: [
      { who: 'narrator', text: 'At dawn a fleet of gliders circles the island, sails patched from the flags of a hundred islands.' },
      { who: 'wren', text: 'Captain Wren, of the Driftfolk. We never land, keeper. Land sinks. But word is there’s an island out here that refused to.' },
      { who: 'wren', text: 'We dive the White for what the sunken islands left behind. Last month we brought up something that belongs to you.' },
      { who: 'narrator', text: 'She drops a tin box on the grass. Inside, wrapped in oilcloth, is one of the twelve torn pages.' },
      { who: 'mio', face: 'surprised', text: 'It’s Grandma’s hand. A list of names. Nine of them… and a tenth, crossed out so hard the pen went through the paper.' },
    ],
  },
  {
    id: 'buried',
    n: 15,
    title: 'What Grandma buried',
    need: { grownDays: CHAPTER_DAYS['buried'] },
    unlock: 'Grow 120 days',
    lines: [
      { who: 'narrator', text: 'A hundred and twenty days. The cabin floor has been warm all winter. Mio and Sora finally pull up the boards and dig.' },
      { who: 'mio', face: 'surprised', text: 'A root. Going straight down through the bottom of the island, into the clouds. And it’s glowing. It’s beating, like a heart.' },
      { who: 'sora', text: 'Every island has one, the Driftfolk say. A taproot. On the dead islands they’re grey as ash. I’ve never seen one lit.' },
      { who: 'journal', text: '“If you are reading this, child, you found the root. Good. Keep it warm. It is the last thread to the Heartwood, and the Heartwood is the last thread to everything.”' },
      { who: 'mio', face: 'calm', text: 'The Heartwood. The first tree, the one every other tree grew from. I thought it was a bedtime story.' },
    ],
  },
  {
    id: 'wardens',
    n: 16,
    title: 'The Nine Rootwardens',
    need: { grownDays: CHAPTER_DAYS['wardens'] },
    unlock: 'Grow 150 days',
    lines: [
      { who: 'narrator', text: 'A hundred and fifty days. With Teru’s lights and Wren’s divers, three more torn pages come home. Read together, they tell the oldest story on Amagi.' },
      { who: 'journal', text: '“A thousand years ago the sky was empty. Nine people climbed above the clouds with a single seed and planted it in the still eye of the White. They were the Rootwardens. The tree was the Heartwood. Its roots became the islands.”' },
      { who: 'journal', text: '“Their oath was short. One thing, wholly. Then the next.”' },
      { who: 'mio', face: 'calm', text: '…One thing, wholly. Then the next. Grandma used to say it when she thought I was asleep.' },
      { who: 'journal', text: '“There was a tenth Warden. Ves. He loved people too much to watch them fail, so he made them a gift: a voice that said wait. Wait until you’re ready. Wait until it can be perfect.”' },
      { who: 'mio', face: 'sad', text: 'The Murmur was a person. A Warden. And Grandma knew all along.' },
    ],
  },

  // ── Book III · The Heartwood ──────────────────────────────────────────────
  {
    id: 'oath',
    n: 17,
    title: 'One thing, wholly',
    need: { grownDays: CHAPTER_DAYS['oath'] },
    unlock: 'Grow 165 days',
    lines: [
      { who: 'narrator', text: 'Mio wakes you before dawn and leads you down to the root. Teru’s light is blinking. So are eleven others.' },
      { who: 'mio', face: 'calm', text: 'The Lamplighters want to know if you’ll take the oath. Not because you have to. Because you’ve been doing it all along without a name for it.' },
      { who: 'mio', face: 'determined', text: 'Say it with me? One thing, wholly. Then the next.' },
      { who: 'narrator', text: 'The root flares white. Far below the White, something enormous turns over in its sleep.' },
      { who: 'mio', face: 'joy', text: 'That’s it. You’re a Rootwarden. The first new one in a thousand years.' },
    ],
  },
  {
    id: 'fog',
    n: 18,
    title: 'The fog wall',
    need: { grownDays: CHAPTER_DAYS['fog'] },
    unlock: 'Grow 180 days',
    lines: [
      { who: 'narrator', text: 'Half a year. The Murmur stops whispering. It comes as a wall of fog, rolling over the woken islands one by one, and where it passes the lanterns gutter out.' },
      { who: 'murmur', text: 'You can’t keep this up forever. One day you’ll slip, and then it was all for nothing. Why not stop now, while it still looks good?' },
      { who: 'wren', text: 'Fog to port! It’s swallowing Teru’s light! Hold your lanterns, everyone, HOLD!' },
      { who: 'mio', face: 'determined', text: 'It can’t take an island while someone is focusing on it. So we focus. All of us. Right now.' },
      { who: 'narrator', text: 'Across the White, every keeper sits down in the same moment. The fog breaks on the lanterns like surf on rock, and rolls back.' },
      { who: 'sora', text: 'Half a year ago there was one light in this sky. Tonight they held a line.' },
    ],
  },
  {
    id: 'mio-roots',
    n: 19,
    title: 'Mio’s roots',
    need: { grownDays: CHAPTER_DAYS['mio-roots'] },
    unlock: 'Grow 210 days',
    lines: [
      { who: 'narrator', text: 'Two hundred and ten days. The last of Grandma’s own pages surfaces from a drowned library. Mio reads it alone first. Then she brings it to you.' },
      { who: 'journal', text: '“The Heartwood was dying, so I took its last seed and planted it under my floorboards. It did not grow into a tree. It grew into a little girl with leaves in her hair, who laughed whenever anyone near her gave something their whole attention.”' },
      { who: 'mio', face: 'sad', text: 'That’s why I can never sit still long enough for the trees. I can’t give attention. I am attention. Every hour anyone ever gave went somewhere, and some of it became me.' },
      { who: 'mio', face: 'calm', text: 'That’s why I felt you on the very first day, like warmth coming up through the ground. I’m the Heartwood’s seed.' },
      { who: 'mio', face: 'sad', text: 'Say something. Please. Anything.' },
      { who: 'sora', text: 'You’re still my sister. Leaves in your hair and everything.' },
    ],
  },
  {
    id: 'map',
    n: 20,
    title: 'The twelfth page',
    need: { grownDays: CHAPTER_DAYS['map'] },
    unlock: 'Grow 240 days',
    lines: [
      { who: 'narrator', text: 'Two hundred and forty days. Wren’s divers pull the twelfth page from the deepest wreck yet. It’s a map drawn in root-ink, and the ink moves.' },
      { who: 'wren', text: 'Twenty years I’ve sailed the White and never once seen its centre. Every compass we own spins itself silly out there.' },
      { who: 'mio', face: 'surprised', text: 'The Stillpoint. The eye of the White, where the Nine planted the first seed. The Heartwood is still standing there. What’s left of it.' },
      { who: 'journal', text: '“If the Murmur ever reaches the Heartwood, it will tell the oldest tree in the world to rest. And the tree will listen.”' },
      { who: 'mio', face: 'determined', text: 'Then we get there first.' },
    ],
  },
  {
    id: 'long-night',
    n: 21,
    title: 'The longest night',
    need: { grownDays: CHAPTER_DAYS['long-night'] },
    unlock: 'Grow 270 days',
    lines: [
      { who: 'narrator', text: 'The Murmur has been silent for weeks. Then, on the longest night of the year, it speaks to you alone.' },
      { who: 'murmur', text: 'Keeper. I don’t hate you. I was a Warden too. I watched them grind themselves to dust trying to be perfect. I only wanted no one to fail anymore.' },
      { who: 'murmur', text: 'You will miss a day. Everyone does. And when you do, it all goes back to grey. Why not stop before it hurts?' },
      { who: 'mio', face: 'determined', text: 'Then we’ll miss a day. And the day after, we sit back down. The oath is one thing, wholly, then the next. It never said never miss.' },
      { who: 'narrator', text: 'You light the lantern anyway. Out in the dark, lights answer: every keeper who ever came back after a missed day.' },
      { who: 'mio', face: 'smile', text: 'Grandma missed more days than anyone I know. She just never stopped coming back.' },
    ],
  },
  {
    id: 'voyage',
    n: 22,
    title: 'Into the White',
    need: { grownDays: CHAPTER_DAYS['voyage'] },
    unlock: 'Grow 300 days',
    lines: [
      { who: 'narrator', text: 'Three hundred days. The woken islands start to move, slowly, as if pulled, drifting into a line that points at the heart of the White.' },
      { who: 'sora', text: 'They’re making a road. The roots are pulling them into a bridge, island to island, all the way to the Stillpoint.' },
      { who: 'wren', text: 'Driftfolk don’t land, keeper. But for this we fly escort. Every sail we have.' },
      { who: 'mio', face: 'determined', text: 'Teru lights the way from the front. Every keeper is coming. And our island leads.' },
      { who: 'mio', face: 'calm', text: 'I’m scared. Is that allowed? I’m going to meet my… mother? Grandmother? A tree. I’m going to meet a tree.' },
    ],
  },
  {
    id: 'stillpoint',
    n: 23,
    title: 'The Stillpoint',
    need: { grownDays: CHAPTER_DAYS['stillpoint'] },
    unlock: 'Grow 365 days',
    lines: [
      { who: 'narrator', text: 'One year. At the centre of the White there is no wind at all. The bridge of islands ends at a stump wider than a city, grey as ash. On it sits an old man made of fog.' },
      { who: 'murmur', text: 'So. Hiyo’s seed, and Hiyo’s keeper. Have you come to cut me out of the world?' },
      { who: 'mio', face: 'calm', text: 'No. We came to sit with you. You’ve been out here alone a long time, Ves. Nobody ever gave you their whole attention, did they?' },
      { who: 'narrator', text: 'You sit down beside him. You don’t argue. You just pay attention, the way you have every day for a year. And the fog begins to fall, softly, as rain.' },
      { who: 'murmur', text: '…Oh. So that is what it feels like.' },
      { who: 'narrator', text: 'Where the rain lands, the stump splits, and a green shoot climbs out of the Heartwood. Every island in the sky rises at once.' },
      { who: 'mio', face: 'joy', text: 'LOOK at them! Every single one! Green!' },
      { who: 'sora', text: 'Mio. Look further. Past the edge of the White. There are more lights out there. A lot more.' },
      { who: 'narrator', text: 'There were a hundred islands. You’ve woken every one you can see. The rest lie further out, and the Heartwood has seeds again. Book IV is still growing.' },
    ],
  },
];

/** The story's books, each starting at a chapter. */
export const BOOKS: { roman: string; title: string; from: number }[] = [
  { roman: 'I', title: 'The last island', from: 0 },
  { roman: 'II', title: 'The Murmur', from: 10 },
  { roman: 'III', title: 'The Heartwood', from: 17 },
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
export { STORY_EVENT, loadSave, markSeen, noteFocusSession, type StorySave } from './save';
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
  // the prologue too: it's the reward for a new keeper's first session
  return save.focusSinceRead > 0 || (c.n === 0 && p.grownDays > 0) ? 'ready' : 'after-session';
}

// ── What Mio says right now ──────────────────────────────────────────────────
export interface MoodInput {
  hour: number;
  todaySessions: number;
  todayStage: number;
  streak: number;
  wiltedYesterday: boolean;
  /** Whole days since the last day with focus (0 = yesterday or today). */
  daysAway: number;
  /** Never focused yet: the very first visit. */
  firstDay: boolean;
  /** What the keeper is working on (carried over, or last named). */
  task?: string | null;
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
  if (m.firstDay)
    return { who: 'mio', face: 'smile', text: 'Hi! I’m Mio. Focus for five minutes and this seed grows. I’ll water it, promise.' };
  // Coming back is the whole oath: never a word about what was missed.
  if (m.daysAway >= 3 && m.todaySessions === 0)
    return pick([
      { who: 'mio', face: 'joy', text: 'You’re back! I kept the tea warm. No catching up needed: one small session plants today’s tree.' },
      { who: 'mio', face: 'smile', text: 'There you are. The island waited, it didn’t go anywhere. Ten minutes is plenty today.' },
    ]);
  if (m.wiltedYesterday && m.todaySessions === 0)
    return pick([
      { who: 'mio', face: 'calm', text: 'Yesterday was a rest day. Moss grew where a tree would be. Rest is roots, too.' },
      { who: 'mio', face: 'smile', text: 'Grandma said a forest isn’t a straight line. Shall we plant today’s?' },
    ]);
  if (m.todayStage >= 4)
    return pick([
      { who: 'mio', face: 'joy', text: 'Look at it! A whole tree, in one day. The island feels steadier already.' },
      { who: 'mio', face: 'smile', text: 'Today’s tree is done. Anything more makes it bloom — no pressure!' },
    ]);
  // she notices what you're actually working on
  if (m.task && salt % 3 === 1)
    return pick([
      { who: 'mio', face: 'calm', text: `Still on “${m.task}”? One session at a time. I’ll keep the soil warm.` },
      { who: 'mio', face: 'determined', text: `“${m.task}”, huh. The trees don’t mind what it is, only that you stay with it.` },
    ]);
  if (m.todaySessions > 0)
    return pick([
      { who: 'mio', face: 'smile', text: 'It’s getting taller. I keep checking on it every few minutes. Is that weird?' },
      { who: 'mio', face: 'determined', text: 'Halfway there! One more session and I think it’ll reach the cabin roof.' },
    ]);
  if (m.hour >= 21 || m.hour < 5)
    return pick([
      { who: 'mio', face: 'calm', text: 'The fireflies are out. If you’re tired, sleep. The trees keep till morning.' },
      { who: 'mio', face: 'calm', text: 'It’s late. Sleep is good for roots, too. If you do want one more, I’ll keep you company.' },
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
    return pick([{ who: 'mio', face: 'smile', text: `${m.streak} days of coming back. The lantern likes that.` }]);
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

/**
 * Letters that arrive between chapters, so the long stretches late in the
 * story are never silent. Each opens by days grown.
 */
export interface Letter {
  id: string;
  days: number;
  from: string;
  text: string;
}

export const LETTERS: Letter[] = [
  { id: 'l-sora-1', days: 12, from: 'Sora', text: 'Mio. Found an island with a bakery still standing. No flour, no baker, but the ovens are warm. Somebody was here not long ago. Keep the lantern lit. — S.' },
  { id: 'l-hiyo-1', days: 15, from: 'A loose page of Grandma’s', text: '“Some days the tree barely grows. Plant it anyway. A small tree is a tree; a skipped day is only a skipped day.”' },
  { id: 'l-sora-2', days: 25, from: 'Sora', text: 'The Driftfolk let me fly with them. They say the clouds below are thicker this year. I think it’s the opposite. I think they’re lifting. — S.' },
  { id: 'l-teru-1', days: 40, from: 'Teru, in lantern code', text: 'SAW. YOUR. LIGHT. AGAIN. KEEP. IT. STEADY. NOT. BRIGHT.' },
  { id: 'l-hiyo-2', days: 55, from: 'A loose page of Grandma’s', text: '“Rest the seventh day. The roots do their best work while you sleep.”' },
  { id: 'l-wren-1', days: 70, from: 'Captain Wren', text: 'Your brother talks about you too much. We dove a wreck yesterday: a whole library, waterlogged. Some pages are dry. I’m saving them for you.' },
  { id: 'l-sora-3', days: 85, from: 'Sora', text: 'Nearly there. The glider’s held together with string and stubbornness. Put the kettle on. — S.' },
  { id: 'l-teru-2', days: 100, from: 'Teru, in lantern code', text: 'NINE. LIGHTS. NOW. YOU. STARTED. THAT.' },
  { id: 'l-hiyo-3', days: 135, from: 'A loose page of Grandma’s', text: '“Ves was the kindest of us. That is what made him dangerous: he could not bear to watch anyone try and fail.”' },
  { id: 'l-wren-2', days: 195, from: 'Captain Wren', text: 'The fog came for my fleet last night and stopped at your lights. I don’t say thank you often. This is one of those times.' },
  { id: 'l-sora-4', days: 225, from: 'Sora', text: 'Mio, whatever you are, you’re still the girl who ate all the plums and blamed the wind. — S.' },
  { id: 'l-teru-3', days: 255, from: 'Teru, in lantern code', text: 'OLD. EYES. TIRED. BUT. I. WILL. SEE. THE. STILLPOINT. LIGHT. THE. WAY.' },
  { id: 'l-hiyo-4', days: 285, from: 'A loose page of Grandma’s', text: '“If you find him, child, don’t fight him. Sit with him. Nobody ever has.”' },
  { id: 'l-sora-5', days: 330, from: 'Sora', text: 'Thirty-five days to the centre. Every island is pulling the same way now. It feels like the whole sky is holding its breath. — S.' },
];

/** The twelve torn pages: how many have come home after each chapter. */
export const PAGES_FOUND: Record<string, number> = { driftfolk: 1, wardens: 4, 'mio-roots': 11, map: 12 };
export const pagesFound = (seen: readonly string[]) => Math.max(0, ...seen.map(id => PAGES_FOUND[id] ?? 0));

export const SPEAKER_NAMES: Record<Speaker, { name: string }> = {
  mio: { name: 'Mio' },
  narrator: { name: '' },
  journal: { name: 'Grandma’s journal' },
  sora: { name: 'Sora' },
  wren: { name: 'Captain Wren' },
  murmur: { name: 'The Murmur' },
};
