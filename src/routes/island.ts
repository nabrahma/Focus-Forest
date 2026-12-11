import { Router, Request, Response } from "express";
import { z } from "zod";
import { requireAuth } from "../middleware/auth";
import { validate } from "../middleware/validate";
import { apiError } from "../lib/apiError";
import { CATALOG, MAX_REACH, type IslandLayout, isItemId } from "../shared/island";
import { IslandError, buyItem, expandIsland, getIslandBoard, getMyIsland, saveLayout, sellItem, setLike, visitIsland } from "../services/islandService";

/**
 * Island building: your island (layout, leaves, score), the shop, saving a
 * layout, visiting and liking other islands, and the best-islands board.
 */
const router = Router();

const STATUS: Record<IslandError["code"], number> = {
  NOT_ENOUGH_LEAVES: 402,
  LIMIT_REACHED: 409,
  INVALID_LAYOUT: 400,
  CONFLICT: 409,
  NOT_FOUND: 404,
};

function fail(res: Response, e: unknown) {
  if (e instanceof IslandError) {
    res.status(STATUS[e.code]).json(apiError(e.code, e.message));
    return;
  }
  console.error("[island]", e);
  res.status(500).json(apiError("INTERNAL_ERROR", "Something went wrong."));
}

const tile = z.tuple([z.number().int().min(-MAX_REACH).max(MAX_REACH), z.number().int().min(-MAX_REACH).max(MAX_REACH)]);
const layoutSchema = z.object({
  layout: z.object({
    v: z.literal(1),
    trees: z.record(z.string().regex(/^\d{4}-\d{2}-\d{2}$/), tile).refine(r => Object.keys(r).length <= 5000, "Too many trees."),
    items: z
      .array(z.object({ uid: z.string().min(1).max(40), item: z.string().refine(isItemId, "Unknown item."), at: tile.nullable() }))
      .max(1000),
    expand: z.number().int().min(0).optional(),
  }),
});
const buySchema = z.object({ item: z.string().refine(isItemId, "Unknown item.") });
const sellSchema = z.object({ uid: z.string().min(1).max(40) });
const userIdParam = z.string().min(1).max(64);

// GET /api/v1/island/catalog — what the shop sells
router.get("/catalog", requireAuth, (_req: Request, res: Response) => {
  res.json({ items: CATALOG });
});

// GET /api/v1/island/me — your layout, leaves and score
router.get("/me", requireAuth, async (req: Request, res: Response) => {
  try {
    res.json(await getMyIsland(req.userId));
  } catch (e) {
    fail(res, e);
  }
});

// PUT /api/v1/island/me/layout — move trees and items
router.put("/me/layout", requireAuth, validate(layoutSchema), async (req: Request, res: Response) => {
  try {
    res.json(await saveLayout(req.userId, req.body.layout as IslandLayout));
  } catch (e) {
    fail(res, e);
  }
});

// POST /api/v1/island/me/buy — spend leaves; the item goes to storage
router.post("/me/buy", requireAuth, validate(buySchema), async (req: Request, res: Response) => {
  try {
    res.status(201).json(await buyItem(req.userId, req.body.item));
  } catch (e) {
    fail(res, e);
  }
});

// POST /api/v1/island/me/expand — one more ring of land
router.post("/me/expand", requireAuth, async (req: Request, res: Response) => {
  try {
    res.json(await expandIsland(req.userId));
  } catch (e) {
    fail(res, e);
  }
});

// POST /api/v1/island/me/sell — half the price back
router.post("/me/sell", requireAuth, validate(sellSchema), async (req: Request, res: Response) => {
  try {
    res.json(await sellItem(req.userId, req.body.uid));
  } catch (e) {
    fail(res, e);
  }
});

// GET /api/v1/island/board — best islands this week
router.get("/board", requireAuth, async (req: Request, res: Response) => {
  try {
    res.json({ entries: await getIslandBoard(req.userId) });
  } catch (e) {
    fail(res, e);
  }
});

// GET /api/v1/island/:userId — visit someone's island
router.get("/:userId", requireAuth, async (req: Request, res: Response) => {
  const id = userIdParam.safeParse(req.params.userId);
  if (!id.success) {
    res.status(400).json(apiError("VALIDATION_ERROR", "Invalid user id."));
    return;
  }
  try {
    res.json(await visitIsland(req.userId, id.data));
  } catch (e) {
    fail(res, e);
  }
});

// PUT / DELETE /api/v1/island/:userId/like — like this week, or take it back
for (const [method, liked] of [["put", true], ["delete", false]] as const) {
  router[method]("/:userId/like", requireAuth, async (req: Request, res: Response) => {
    const id = userIdParam.safeParse(req.params.userId);
    if (!id.success) {
      res.status(400).json(apiError("VALIDATION_ERROR", "Invalid user id."));
      return;
    }
    try {
      res.json(await setLike(req.userId, id.data, liked));
    } catch (e) {
      fail(res, e);
    }
  });
}

export default router;
