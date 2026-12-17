/**
 * Stats Routes
 * 
 * Provides authenticated endpoints for retrieving user statistics and streak information.
 * All endpoints require authentication via Bearer token in Authorization header.
 * 
 * Endpoints:
 * - GET /api/v1/stats/summary - Returns aggregate statistics for the authenticated user
 * - GET /api/v1/stats/streak - Returns streak information for the authenticated user
 */

import { prisma } from "../lib/prisma";
import { Router, Request, Response } from "express";
import { requireAuth } from "../middleware/auth";
import { apiError } from "../lib/apiError";
import { getSummaryStats, getStreakStats, getWeekStats } from "../services/statsService";

const router = Router();

// ---------------------------------------------------------------------------
// GET /api/v1/stats/summary
// Returns aggregate statistics for the authenticated user.
// No request body or query params needed.
// ---------------------------------------------------------------------------
router.get(
  "/summary",
  requireAuth,
  async (req: Request, res: Response): Promise<void> => {
    try {
      const stats = await getSummaryStats(req.userId);
      res.status(200).json(stats);
    } catch (error) {
      console.error("Stats summary error:", error);
      res
        .status(500)
        .json(apiError("INTERNAL_ERROR", "Failed to fetch statistics. Please try again."));
    }
  }
);

// ---------------------------------------------------------------------------
// GET /api/v1/stats/streak
// Returns streak information for the authenticated user.
// No request body or query params needed.
// ---------------------------------------------------------------------------
router.get(
  "/streak",
  requireAuth,
  async (req: Request, res: Response): Promise<void> => {
    try {
      const streak = await getStreakStats(req.userId);
      res.status(200).json(streak);
    } catch (error) {
      console.error("Stats streak error:", error);
      res
        .status(500)
        .json(apiError("INTERNAL_ERROR", "Failed to fetch streak data. Please try again."));
    }
  }
);

// ---------------------------------------------------------------------------
// GET /api/v1/stats/week
// Weekly summary for the user's current local week (PRD 3.12).
// ---------------------------------------------------------------------------
router.get(
  "/week",
  requireAuth,
  async (req: Request, res: Response): Promise<void> => {
    try {
      res.status(200).json(await getWeekStats(req.userId));
    } catch (error) {
      console.error("Stats week error:", error);
      res
        .status(500)
        .json(apiError("INTERNAL_ERROR", "Failed to fetch weekly summary. Please try again."));
    }
  }
);

// ---------------------------------------------------------------------------
// GET /api/v1/stats/live
// How many keepers are focusing right now, everywhere. Counted at most every
// 30 seconds, so a million open timers cost one query a half-minute.
// ---------------------------------------------------------------------------
let live = { at: 0, focusing: 0 };
router.get("/live", requireAuth, async (_req: Request, res: Response): Promise<void> => {
  if (Date.now() - live.at > 30_000) {
    const focusing = await prisma.session.count({ where: { state: "active", expectedEndAt: { gt: new Date() } } });
    live = { at: Date.now(), focusing };
  }
  res.json({ focusing: live.focusing });
});

export default router;
