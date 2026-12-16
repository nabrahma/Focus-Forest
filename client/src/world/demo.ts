import { addDays, todayStr } from '../lib/forest';
import { hash2 } from './art';
import { type DayInput, buildWorld } from './world';

/** A sample island for the sign-in screen: ~7 weeks of a good habit. */
export function demoWorld(days = 48) {
  const today = todayStr();
  const list: DayInput[] = [];
  for (let k = days - 1; k >= 1; k--) {
    const bare = hash2(k, 3, 9) < 0.08;
    list.push({
      date: addDays(today, -k),
      stage: bare ? 0 : Math.min(4, 2 + Math.floor(hash2(k, 4, 9) * 3)),
      glow: hash2(k, 5, 9) < 0.22 ? 3 + Math.round(hash2(k, 6, 9)) : 0,
      sessions: bare ? 0 : 3,
      bare,
    });
  }
  list.push({ date: today, stage: 2, glow: 0, sessions: 2, bare: false });
  // the story's start: every other island dead, grass just showing on the first
  return { ...buildWorld(list, today, { grownDays: days, bestStreak: 21 }, 'demo-island'), sky: 3 };
}
