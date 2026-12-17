import webpush from "web-push";
import { prisma } from "./prisma";

/**
 * Web Push: how a phone in a pocket hears "session complete". A page that's
 * been put away can't run a timer (the phone suspends it), so the server,
 * which knows when every session ends, sends the notification instead.
 *
 * Off unless VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY are set
 * (`npx web-push generate-vapid-keys` makes a pair).
 */
const PUBLIC = process.env.VAPID_PUBLIC_KEY;
const PRIVATE = process.env.VAPID_PRIVATE_KEY;
export const pushEnabled = !!(PUBLIC && PRIVATE);
if (pushEnabled) webpush.setVapidDetails(process.env.VAPID_SUBJECT || "mailto:hello@focusforest.app", PUBLIC!, PRIVATE!);

export const pushPublicKey = () => (pushEnabled ? PUBLIC! : null);

/** Send to every device the user has turned alerts on for; forget dead ones. */
export async function pushTo(userId: string, payload: { title: string; body: string; url?: string }) {
  if (!pushEnabled) return 0;
  const subs = await prisma.pushSubscription.findMany({ where: { userId } });
  let sent = 0;
  await Promise.all(
    subs.map(async (s) => {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(payload), { TTL: 600 });
        sent++;
      } catch (err) {
        const code = (err as { statusCode?: number }).statusCode;
        // 404/410: the browser dropped this subscription
        if (code === 404 || code === 410) await prisma.pushSubscription.delete({ where: { endpoint: s.endpoint } }).catch(() => undefined);
      }
    })
  );
  return sent;
}
