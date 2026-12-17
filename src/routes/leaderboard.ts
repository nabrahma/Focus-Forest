import { Router, Request, Response } from "express";
import { z } from "zod";
import { requireAuth } from "../middleware/auth";
import { apiError } from "../lib/apiError";
import { getSoloLeaderboard, getGroupsLeaderboard } from "../services/leaderboardService";
import { getLeague } from "../services/leagueService";

const router = Router();

// ---------------------------------------------------------------------------
// Shared query schema — ?scope=global|friends|none&page=1&limit=20
// ---------------------------------------------------------------------------
const leaderboardQuerySchema = z.object({
  scope: z.enum(["global", "friends", "none"]).default("global"),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

// ---------------------------------------------------------------------------
// GET /api/v1/leaderboard/solo
// Global solo leaderboard ranked by all-time completed trees (stage=4).
// Returns: rank, userId, name, totalTrees, currentStreak
// ---------------------------------------------------------------------------
router.get(
  "/solo",
  requireAuth,
  async (req: Request, res: Response): Promise<void> => {
    const query = leaderboardQuerySchema.safeParse(req.query);
    if (!query.success) {
      res.status(400).json(apiError("VALIDATION_ERROR", "Invalid query parameters."));
      return;
    }

    const { scope, page, limit } = query.data;
    const { entries, total } = await getSoloLeaderboard(page, limit, scope, req.userId);
    res.json({ scope, entries, total, page, limit });
  }
);

// ---------------------------------------------------------------------------
// GET /api/v1/leaderboard/league
// This week's league: ~25 keepers at your level, ranked by stages grown this
// week (a day tops out at 4). See services/leagueService.
// ---------------------------------------------------------------------------
router.get(
  "/league",
  requireAuth,
  async (req: Request, res: Response): Promise<void> => {
    res.json(await getLeague(req.userId));
  }
);

// ---------------------------------------------------------------------------
// GET /api/v1/leaderboard/groups
// Global groups leaderboard ranked by combined completed trees.
// Returns: rank, groupId, name, totalTrees, memberCount
// ---------------------------------------------------------------------------
router.get(
  "/groups",
  requireAuth,
  async (req: Request, res: Response): Promise<void> => {
    const query = leaderboardQuerySchema.safeParse(req.query);
    if (!query.success) {
      res.status(400).json(apiError("VALIDATION_ERROR", "Invalid query parameters."));
      return;
    }

    const { scope, page, limit } = query.data;
    const { entries, total } = await getGroupsLeaderboard(page, limit, scope, req.userId);
    res.json({ scope, entries, total, page, limit });
  }
);

export default router;
