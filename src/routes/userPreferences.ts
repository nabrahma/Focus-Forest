import { Router, Request, Response } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { requireAuth } from "../middleware/auth";
import { validate } from "../middleware/validate";
import { apiError } from "../lib/apiError";
import { VARIANT_IDS } from "../config/timerVariants";

const router = Router();

// ---------------------------------------------------------------------------
// GET /api/v1/user/preferences
// Returns user's saved timer preferences including leaf badge count
// ---------------------------------------------------------------------------
router.get(
  "/preferences",
  requireAuth,
  async (req: Request, res: Response): Promise<void> => {
    const userId = req.userId!;

    // Fetch user with preferences
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { preferences: true },
    });

    if (!user) {
      res.status(404).json(apiError("USER_NOT_FOUND", "User not found."));
      return;
    }

    // Count completed trees (stage = 4) for leaf badge
    const leafCount = await prisma.dailyTree.count({
      where: {
        userId,
        stage: 4,
      },
    });

    // Get most recent task text from sessions
    const lastSession = await prisma.session.findFirst({
      where: {
        userId,
        taskText: { not: null },
      },
      orderBy: { createdAt: "desc" },
      select: { taskText: true },
    });

    // Parse preferences JSON (default to empty object if null)
    const prefs = (user.preferences as Record<string, any>) ?? {};
    const selectedVariant = prefs.selectedVariant ?? "classic";
    const lastTaskText = prefs.lastTaskText ?? lastSession?.taskText ?? "";
    const alwaysUseVariant = prefs.alwaysUseVariant === true;
    // Mio's story save follows the account across devices (see PATCH)
    const story = prefs.story ?? null;

    res.status(200).json({
      selectedVariant,
      alwaysUseVariant,
      leafCount,
      lastTaskText,
      story,
    });
  }
);

// ---------------------------------------------------------------------------
// PATCH /api/v1/user/preferences
// Persists user's selected timer variant and last task text
// ---------------------------------------------------------------------------
const updatePreferencesSchema = z.object({
  // Must stay in lock-step with the Prisma `Variant` enum — "deep"/"ultra" are
  // not variants and were silently rejecting every Deep Work / Flow preference.
  selectedVariant: z.enum(VARIANT_IDS).optional(),
  lastTaskText: z.string().max(120).optional(),
  alwaysUseVariant: z.boolean().optional(),
  story: z
    .object({
      seen: z.array(z.string().max(40)).max(200),
      tutorialDone: z.boolean(),
      focusSinceRead: z.number().int().min(0).max(10_000),
      choices: z.record(z.string().max(40), z.string().max(40)).optional(),
    })
    .optional(),
});

/**
 * Two devices may each have read chapters the other hasn't: the story only
 * ever moves forward, so saves are merged (every chapter seen anywhere, the
 * lesson done anywhere), never overwritten.
 */
function mergeStory(a: any, b: any) {
  if (!a) return b;
  return {
    seen: [...new Set([...(a.seen ?? []), ...(b.seen ?? [])])],
    tutorialDone: !!(a.tutorialDone || b.tutorialDone),
    focusSinceRead: b.focusSinceRead ?? a.focusSinceRead ?? 0,
    choices: { ...(a.choices ?? {}), ...(b.choices ?? {}) },
  };
}

router.patch(
  "/preferences",
  requireAuth,
  validate(updatePreferencesSchema),
  async (req: Request, res: Response): Promise<void> => {
    const userId = req.userId!;
    const updates = req.body as z.infer<typeof updatePreferencesSchema>;

    // Fetch current preferences
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { preferences: true },
    });

    if (!user) {
      res.status(404).json(apiError("USER_NOT_FOUND", "User not found."));
      return;
    }

    // Merge new values into existing preferences
    const currentPrefs = (user.preferences as Record<string, any>) ?? {};
    const updatedPrefs = {
      ...currentPrefs,
      ...updates,
      ...(updates.story ? { story: mergeStory(currentPrefs.story, updates.story) } : {}),
    };

    // Update user preferences
    await prisma.user.update({
      where: { id: userId },
      data: { preferences: updatedPrefs },
    });

    res.status(200).json({ ok: true, story: updatedPrefs.story ?? null });
  }
);

export default router;
