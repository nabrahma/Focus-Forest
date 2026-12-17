import { prisma } from "../lib/prisma";
import { pushEnabled, pushTo } from "../lib/push";

/**
 * Every 15 seconds: sessions whose time is up get one "session complete"
 * push (the page that started them may be asleep in a pocket). Marked
 * `notifiedAt` first, so a slow send or a second server never sends twice.
 */
export function startSessionPush() {
  if (!pushEnabled) return { stop() {} };
  let busy = false;
  const tick = async () => {
    if (busy) return;
    busy = true;
    try {
      const now = new Date();
      const due = await prisma.session.findMany({
        where: { state: "active", notifiedAt: null, expectedEndAt: { lte: now, gt: new Date(now.getTime() - 10 * 60_000) } },
        select: { id: true, userId: true, taskText: true },
        take: 500,
      });
      for (const s of due) {
        const claimed = await prisma.session.updateMany({ where: { id: s.id, notifiedAt: null }, data: { notifiedAt: now } });
        if (!claimed.count) continue;
        await pushTo(s.userId, {
          title: "Session complete 🌱",
          body: s.taskText ? `Did you finish “${s.taskText}”? Come back to log it.` : "Your tree grew. Come back to log it and take a break.",
          url: "/",
        });
      }
    } catch (err) {
      console.error("[sessionPush]", err);
    } finally {
      busy = false;
    }
  };
  const id = setInterval(() => void tick(), 15_000);
  return { stop: () => clearInterval(id) };
}
