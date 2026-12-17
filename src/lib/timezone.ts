/**
 * Time zones done the calendar way: keepers store an IANA zone
 * ("Asia/Kolkata"), and the minutes-from-UTC used for their day is derived
 * from it, so daylight saving moves it on its own.
 */

/** Is this a zone the runtime knows? */
export function isZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** Minutes east of UTC in `tz` at `at` (IST = 330, New York in winter = -300). */
export function offsetOf(tz: string, at = new Date()): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(at);
  const n = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  const local = Date.UTC(n("year"), n("month") - 1, n("day"), n("hour"), n("minute"), n("second"));
  return Math.round((local - Math.floor(at.getTime() / 1000) * 1000) / 60_000);
}

/** How often travel (a new zone or offset) may move someone's day. */
export const ZONE_CHANGE_MS = 20 * 3600_000;
