import { Router, Request, Response } from "express";
import { z } from "zod";
import { requireAuth } from "../middleware/auth";
import { validate } from "../middleware/validate";
import { prisma } from "../lib/prisma";
import { pushPublicKey } from "../lib/push";

const router = Router();

/** GET /api/v1/push/key — the server's public key, or null when push is off. */
router.get("/key", (_req: Request, res: Response) => {
  res.json({ publicKey: pushPublicKey() });
});

const subSchema = z.object({
  endpoint: z.string().url().max(1000),
  keys: z.object({ p256dh: z.string().max(200), auth: z.string().max(100) }),
});

/** POST /api/v1/push/subscribe — this device wants "session complete" alerts. */
router.post("/subscribe", requireAuth, validate(subSchema), async (req: Request, res: Response) => {
  const { endpoint, keys } = req.body as z.infer<typeof subSchema>;
  await prisma.pushSubscription.upsert({
    where: { endpoint },
    update: { userId: req.userId, p256dh: keys.p256dh, auth: keys.auth },
    create: { userId: req.userId, endpoint, p256dh: keys.p256dh, auth: keys.auth },
  });
  res.status(201).json({ ok: true });
});

/** DELETE /api/v1/push/subscribe — stop alerts on this device. */
router.delete("/subscribe", requireAuth, async (req: Request, res: Response) => {
  const endpoint = typeof req.body?.endpoint === "string" ? req.body.endpoint : null;
  if (endpoint) await prisma.pushSubscription.deleteMany({ where: { endpoint, userId: req.userId } });
  res.json({ ok: true });
});

export default router;
