import { Router, Request, Response } from "express";
import { z } from "zod";
import { requireAuth } from "../middleware/auth";
import { validate } from "../middleware/validate";
import { apiError } from "../lib/apiError";
import { prisma, isUniqueViolation } from "../lib/prisma";
import { computeStageProgress } from "../services/scoreEngine";
import { TREE_SPECIES, upsertDailyTree } from "../services/treeService";
import { upsertStreak } from "../services/streakService";

const router = Router();

// ---------------------------------------------------------------------------
// Zod schemas
//
// There is deliberately no "submit a finished session" endpoint: a session only
// counts if the server saw it start (POST /start) and at least 80% of its focus
// time elapse before POST /:id/complete. Otherwise any client could grow a full
// tree — and climb the leaderboard — with a single request.
// ---------------------------------------------------------------------------
const startSessionSchema = z.object({
  variant: z.enum(["sprint", "classic", "deep_work", "flow", "custom"]),
  focusMinutes: z.number().int().min(1).max(240),
  taskText: z.string().max(200).nullish(),
  clientSessionId: z.string().uuid(),
  species: z.enum(TREE_SPECIES).nullish(),
});

const completeSessionSchema = z.object({
  taskStatus: z.enum(["completed", "carried", "none"]),
});

/** Fraction of the planned focus time that must elapse before completion. */
const MIN_ELAPSED_FRACTION = 0.8;

// ---------------------------------------------------------------------------
// POST /api/v1/sessions/start
// Start a focus session (state=active).
//
// A user has at most one active session. Starting a new one abandons any that
// is still open — otherwise parallel timers would multiply focus minutes, and a
// tab closed mid-session would leave an orphan running.
// ---------------------------------------------------------------------------
router.post(
  "/start",
  requireAuth,
  validate(startSessionSchema),
  async (req: Request, res: Response): Promise<void> => {
    const body = req.body as z.infer<typeof startSessionSchema>;
    const userId = req.userId;

    const user = await prisma.user.findUnique({ where: { id: userId }, select: { id: true } });
    if (!user) {
      res.status(401).json(apiError("UNAUTHORIZED", "User profile not found."));
      return;
    }

    const startedAt = new Date();
    const expectedEndAt = new Date(startedAt.getTime() + body.focusMinutes * 60 * 1000);

    try {
      const session = await prisma.$transaction(async (tx) => {
        await tx.session.updateMany({
          where: { userId, state: "active" },
          data: { state: "abandoned", abandonedAt: startedAt },
        });
        return tx.session.create({
          data: {
            userId,
            variant: body.variant,
            focusMinutes: body.focusMinutes,
            taskText: body.taskText ?? null,
            taskStatus: "none", // set on completion
            stageProgress: 0, // computed on completion
            clientSessionId: body.clientSessionId,
            species: body.species ?? null,
            state: "active",
            startedAt,
            expectedEndAt,
          },
        });
      });

      res.status(201).json({ sessionId: session.id, expectedEndAt: session.expectedEndAt });
    } catch (err) {
      // Same clientSessionId twice (double-click, retried request).
      if (isUniqueViolation(err)) {
        res.status(409).json(apiError("DUPLICATE_SESSION", "This session has already been started."));
        return;
      }
      throw err;
    }
  }
);

/**
 * Loads a session and checks it belongs to the user and is still active.
 * Sends the error response and returns null when it does not.
 */
async function loadActiveSession(id: string, userId: string, res: Response) {
  const session = await prisma.session.findUnique({ where: { id } });

  if (!session) {
    res.status(404).json(apiError("SESSION_NOT_FOUND", "Session not found."));
    return null;
  }
  if (session.userId !== userId) {
    res.status(403).json(apiError("FORBIDDEN", "You do not own this session."));
    return null;
  }
  if (session.state !== "active") {
    res.status(400).json(apiError("SESSION_NOT_ACTIVE", `Session is already ${session.state}.`));
    return null;
  }
  return session;
}

// ---------------------------------------------------------------------------
// POST /api/v1/sessions/:id/complete
// Complete an active session (requires 80% of the focus time to have elapsed).
// ---------------------------------------------------------------------------
router.post(
  "/:id/complete",
  requireAuth,
  validate(completeSessionSchema),
  async (req: Request, res: Response): Promise<void> => {
    const id = req.params.id as string;
    const body = req.body as z.infer<typeof completeSessionSchema>;
    const userId = req.userId;

    const session = await loadActiveSession(id, userId, res);
    if (!session) return;

    if (!session.startedAt) {
      res.status(400).json(apiError("INVALID_SESSION", "Session has no start time."));
      return;
    }

    const elapsedMinutes = (Date.now() - session.startedAt.getTime()) / 60_000;
    const requiredMinutes = session.focusMinutes * MIN_ELAPSED_FRACTION;

    if (elapsedMinutes < requiredMinutes) {
      res.status(400).json(
        apiError(
          "SESSION_TOO_SHORT",
          `Session must run for at least ${requiredMinutes.toFixed(1)} minutes (80% of ${session.focusMinutes} minutes). Elapsed: ${elapsedMinutes.toFixed(1)} minutes.`
        )
      );
      return;
    }

    // Score engine — server-side only, never trust client values.
    const { stageProgress } = computeStageProgress({
      focusMinutes: session.focusMinutes,
      taskStatus: body.taskStatus,
    });

    // Conditional update: two racing /complete calls must not both count.
    const { count } = await prisma.session.updateMany({
      where: { id, state: "active" },
      data: { state: "completed", taskStatus: body.taskStatus, stageProgress },
    });
    if (count === 0) {
      res.status(400).json(apiError("SESSION_NOT_ACTIVE", "Session is no longer active."));
      return;
    }

    // The tree is keyed on the local day the session *started*.
    const tree = await upsertDailyTree(userId, session.createdAt, session.species);
    // PRD 3.10: the streak counts every day with at least one session, and must
    // show immediately rather than after the midnight job.
    const streak = await upsertStreak(userId, tree.date);

    res.status(200).json({
      tree: {
        stage: tree.stage,
        glowLevel: tree.glowLevel,
        stageProgress: tree.stageProgress,
        totalSessions: tree.totalSessions,
        sessionsWithTask: tree.sessionsWithTask,
        species: tree.species,
      },
      streak: {
        currentStreak: streak.currentStreak,
        longestStreak: streak.longestStreak,
      },
    });
  }
);

// ---------------------------------------------------------------------------
// POST /api/v1/sessions/:id/abandon
// ---------------------------------------------------------------------------
router.post(
  "/:id/abandon",
  requireAuth,
  async (req: Request, res: Response): Promise<void> => {
    const id = req.params.id as string;

    const session = await loadActiveSession(id, req.userId, res);
    if (!session) return;

    await prisma.session.updateMany({
      where: { id, state: "active" },
      data: { state: "abandoned", abandonedAt: new Date() },
    });

    res.status(200).json({ message: "Session abandoned successfully." });
  }
);

// ---------------------------------------------------------------------------
// GET /api/v1/sessions
// Session history with optional date range filters.
// ---------------------------------------------------------------------------
const sessionQuerySchema = z.object({
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

router.get(
  "/",
  requireAuth,
  async (req: Request, res: Response): Promise<void> => {
    try {
      const query = sessionQuerySchema.safeParse(req.query);
      if (!query.success) {
        res.status(400).json(apiError("VALIDATION_ERROR", "Invalid query parameters."));
        return;
      }

      const { startDate, endDate, limit, offset } = query.data;

      // startDate / endDate are the user's *local* calendar days. Shift them by
      // the stored UTC offset so "sessions on 2026-09-22" means that day in the
      // user's timezone — for IST that window starts at 18:30 UTC the day before.
      const user = await prisma.user.findUnique({
        where: { id: req.userId },
        select: { utcOffset: true },
      });
      const offsetMs = (user?.utcOffset ?? 0) * 60 * 1000;
      const localDayStart = (d: string) => new Date(new Date(`${d}T00:00:00.000Z`).getTime() - offsetMs);

      const where = {
        userId: req.userId,
        // Active sessions are in-flight timers, not history.
        state: { not: "active" as const },
        ...(startDate || endDate
          ? {
              createdAt: {
                ...(startDate ? { gte: localDayStart(startDate) } : {}),
                ...(endDate
                  ? { lt: new Date(localDayStart(endDate).getTime() + 86400000) }
                  : {}),
              },
            }
          : {}),
      };

      const [sessions, total] = await Promise.all([
        prisma.session.findMany({
          where,
          orderBy: { createdAt: "desc" },
          take: limit,
          skip: offset,
          select: {
            id: true,
            variant: true,
            focusMinutes: true,
            taskText: true,
            taskStatus: true,
            stageProgress: true,
            state: true,
            createdAt: true,
          },
        }),
        prisma.session.count({ where }),
      ]);

      res.status(200).json({ sessions, total });
    } catch (err) {
      console.error("Sessions list error:", err);
      res.status(500).json(apiError("INTERNAL_ERROR", "Failed to fetch sessions."));
    }
  }
);

export default router;
