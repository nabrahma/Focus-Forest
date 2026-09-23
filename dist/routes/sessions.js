"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const zod_1 = require("zod");
const auth_1 = require("../middleware/auth");
const validate_1 = require("../middleware/validate");
const apiError_1 = require("../lib/apiError");
const prisma_1 = require("../lib/prisma");
const scoreEngine_1 = require("../services/scoreEngine");
const treeService_1 = require("../services/treeService");
const streakService_1 = require("../services/streakService");
const router = (0, express_1.Router)();
// ---------------------------------------------------------------------------
// Zod schema for POST /sessions
// Exactly per docs/API.md
// ---------------------------------------------------------------------------
const sessionSchema = zod_1.z.object({
    variant: zod_1.z.enum(["sprint", "classic", "deep_work", "flow", "custom"]),
    focusMinutes: zod_1.z.number().int().min(1).max(240),
    taskText: zod_1.z.string().max(200).nullish(),
    taskStatus: zod_1.z.enum(["completed", "carried", "none"]).default("none"),
    clientSessionId: zod_1.z.string().uuid(),
});
// ---------------------------------------------------------------------------
// Zod schemas for immersive mode endpoints
// ---------------------------------------------------------------------------
const startSessionSchema = zod_1.z.object({
    variant: zod_1.z.enum(["sprint", "classic", "deep_work", "flow", "custom"]),
    focusMinutes: zod_1.z.number().int().min(1).max(240),
    taskText: zod_1.z.string().max(200).nullish(),
    clientSessionId: zod_1.z.string().uuid(),
});
const completeSessionSchema = zod_1.z.object({
    taskStatus: zod_1.z.enum(["completed", "carried", "none"]),
});
// ---------------------------------------------------------------------------
// POST /api/v1/sessions
// Submit a completed focus session. Score engine runs server-side only.
// ---------------------------------------------------------------------------
router.post("/", auth_1.requireAuth, (0, validate_1.validate)(sessionSchema), async (req, res) => {
    const body = req.body;
    const userId = req.userId;
    // 1. Deduplication — reject if clientSessionId already processed
    const existingSession = await prisma_1.prisma.session.findUnique({
        where: { clientSessionId: body.clientSessionId },
    });
    if (existingSession) {
        res
            .status(409)
            .json((0, apiError_1.apiError)("DUPLICATE_SESSION", "This session has already been recorded."));
        return;
    }
    // 2. Ensure user row exists in our users table
    //    (Supabase Auth creates auth.users; we sync to public.users)
    const user = await prisma_1.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
        res
            .status(401)
            .json((0, apiError_1.apiError)("UNAUTHORIZED", "User profile not found. Please sign up again."));
        return;
    }
    // 3. Score engine — server-side only, never trust client values
    const { stageProgress } = (0, scoreEngine_1.computeStageProgress)({
        focusMinutes: body.focusMinutes,
        taskStatus: body.taskStatus,
    });
    // 4. Write session row to DB
    const created = await prisma_1.prisma.session.create({
        data: {
            userId,
            variant: body.variant,
            focusMinutes: body.focusMinutes,
            taskText: body.taskText ?? null,
            taskStatus: body.taskStatus,
            stageProgress,
            clientSessionId: body.clientSessionId,
            state: "completed", // Legacy instant submission
            startedAt: null,
            expectedEndAt: null,
        },
    });
    // 5. Update daily tree (upsert)
    const tree = await (0, treeService_1.upsertDailyTree)(userId, created.createdAt);
    // 6. Advance the streak for today. PRD 3.10: the streak counts every
    //    calendar day with at least one session — it must be visible
    //    immediately, not only after the midnight job runs.
    const streak = await (0, streakService_1.upsertStreak)(userId, tree.date);
    // 7. Return response — exactly per docs/API.md
    res.status(200).json({
        tree: {
            stage: tree.stage,
            glowLevel: tree.glowLevel,
            stageProgress: tree.stageProgress,
            totalSessions: tree.totalSessions,
            sessionsWithTask: tree.sessionsWithTask,
        },
        streak: {
            currentStreak: streak.currentStreak,
            longestStreak: streak.longestStreak,
        },
    });
});
// ---------------------------------------------------------------------------
// POST /api/v1/sessions/start
// Start an immersive mode session (state=active)
// ---------------------------------------------------------------------------
router.post("/start", auth_1.requireAuth, (0, validate_1.validate)(startSessionSchema), async (req, res) => {
    const body = req.body;
    const userId = req.userId;
    // 1. Deduplication — reject if clientSessionId already exists
    const existingSession = await prisma_1.prisma.session.findUnique({
        where: { clientSessionId: body.clientSessionId },
    });
    if (existingSession) {
        res
            .status(409)
            .json((0, apiError_1.apiError)("DUPLICATE_SESSION", "This session has already been started."));
        return;
    }
    // 2. Ensure user exists
    const user = await prisma_1.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
        res
            .status(401)
            .json((0, apiError_1.apiError)("UNAUTHORIZED", "User profile not found."));
        return;
    }
    // 3. Calculate expectedEndAt
    const startedAt = new Date();
    const expectedEndAt = new Date(startedAt.getTime() + body.focusMinutes * 60 * 1000);
    // 4. Create session with state=active
    const session = await prisma_1.prisma.session.create({
        data: {
            userId,
            variant: body.variant,
            focusMinutes: body.focusMinutes,
            taskText: body.taskText ?? null,
            taskStatus: "none", // Will be set on completion
            stageProgress: 0, // Will be calculated on completion
            clientSessionId: body.clientSessionId,
            state: "active",
            startedAt,
            expectedEndAt,
        },
    });
    res.status(201).json({
        sessionId: session.id,
        expectedEndAt: session.expectedEndAt,
    });
});
// ---------------------------------------------------------------------------
// POST /api/v1/sessions/:id/complete
// Complete an active session (validates 80% elapsed time)
// ---------------------------------------------------------------------------
router.post("/:id/complete", auth_1.requireAuth, (0, validate_1.validate)(completeSessionSchema), async (req, res) => {
    const { id } = req.params;
    const body = req.body;
    const userId = req.userId;
    // 1. Find session and validate ownership + state
    const session = await prisma_1.prisma.session.findUnique({
        where: { id },
    });
    if (!session) {
        res.status(404).json((0, apiError_1.apiError)("SESSION_NOT_FOUND", "Session not found."));
        return;
    }
    if (session.userId !== userId) {
        res.status(403).json((0, apiError_1.apiError)("FORBIDDEN", "You do not own this session."));
        return;
    }
    if (session.state !== "active") {
        res
            .status(400)
            .json((0, apiError_1.apiError)("SESSION_NOT_ACTIVE", `Session is already ${session.state}.`));
        return;
    }
    // 2. Validate 80% elapsed time
    if (!session.startedAt) {
        res
            .status(400)
            .json((0, apiError_1.apiError)("INVALID_SESSION", "Session has no start time."));
        return;
    }
    const now = new Date();
    const elapsedMs = now.getTime() - session.startedAt.getTime();
    const elapsedMinutes = elapsedMs / (60 * 1000);
    const requiredMinutes = session.focusMinutes * 0.8;
    if (elapsedMinutes < requiredMinutes) {
        res.status(400).json((0, apiError_1.apiError)("SESSION_TOO_SHORT", `Session must run for at least ${requiredMinutes.toFixed(1)} minutes (80% of ${session.focusMinutes} minutes). Elapsed: ${elapsedMinutes.toFixed(1)} minutes.`));
        return;
    }
    // 3. Run score engine
    const { stageProgress } = (0, scoreEngine_1.computeStageProgress)({
        focusMinutes: session.focusMinutes,
        taskStatus: body.taskStatus,
    });
    // 4. Update session to completed
    const completed = await prisma_1.prisma.session.update({
        where: { id },
        data: {
            state: "completed",
            taskStatus: body.taskStatus,
            stageProgress,
        },
    });
    // 5. Update daily tree — keyed on the local day the session *started*
    const tree = await (0, treeService_1.upsertDailyTree)(userId, completed.createdAt);
    // 6. Advance the streak for that day (see note in POST / above)
    const streak = await (0, streakService_1.upsertStreak)(userId, tree.date);
    // 7. Return response
    res.status(200).json({
        tree: {
            stage: tree.stage,
            glowLevel: tree.glowLevel,
            stageProgress: tree.stageProgress,
            totalSessions: tree.totalSessions,
            sessionsWithTask: tree.sessionsWithTask,
        },
        streak: {
            currentStreak: streak.currentStreak,
            longestStreak: streak.longestStreak,
        },
    });
});
// ---------------------------------------------------------------------------
// POST /api/v1/sessions/:id/abandon
// Abandon an active session
// ---------------------------------------------------------------------------
router.post("/:id/abandon", auth_1.requireAuth, async (req, res) => {
    const { id } = req.params;
    const userId = req.userId;
    // 1. Find session and validate ownership + state
    const session = await prisma_1.prisma.session.findUnique({
        where: { id },
    });
    if (!session) {
        res.status(404).json((0, apiError_1.apiError)("SESSION_NOT_FOUND", "Session not found."));
        return;
    }
    if (session.userId !== userId) {
        res.status(403).json((0, apiError_1.apiError)("FORBIDDEN", "You do not own this session."));
        return;
    }
    if (session.state !== "active") {
        res
            .status(400)
            .json((0, apiError_1.apiError)("SESSION_NOT_ACTIVE", `Session is already ${session.state}.`));
        return;
    }
    // 2. Update session to abandoned
    await prisma_1.prisma.session.update({
        where: { id },
        data: {
            state: "abandoned",
            abandonedAt: new Date(),
        },
    });
    res.status(200).json({
        message: "Session abandoned successfully.",
    });
});
// ---------------------------------------------------------------------------
// GET /api/v1/sessions
// Session history with optional date range filters.
// ---------------------------------------------------------------------------
const sessionQuerySchema = zod_1.z.object({
    startDate: zod_1.z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    endDate: zod_1.z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    limit: zod_1.z.coerce.number().int().min(1).max(200).default(50),
    offset: zod_1.z.coerce.number().int().min(0).default(0),
});
router.get("/", auth_1.requireAuth, async (req, res) => {
    try {
        const query = sessionQuerySchema.safeParse(req.query);
        if (!query.success) {
            res.status(400).json((0, apiError_1.apiError)("VALIDATION_ERROR", "Invalid query parameters."));
            return;
        }
        const { startDate, endDate, limit, offset } = query.data;
        // startDate / endDate are the user's *local* calendar days. Shift them by
        // the stored UTC offset so "sessions on 2026-09-22" means that day in the
        // user's timezone — for IST that window starts at 18:30 UTC the day before.
        const user = await prisma_1.prisma.user.findUnique({
            where: { id: req.userId },
            select: { utcOffset: true },
        });
        const offsetMs = (user?.utcOffset ?? 0) * 60 * 1000;
        const localDayStart = (d) => new Date(new Date(`${d}T00:00:00.000Z`).getTime() - offsetMs);
        const where = {
            userId: req.userId,
            // Active sessions are in-flight timers, not history.
            state: { not: "active" },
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
            prisma_1.prisma.session.findMany({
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
            prisma_1.prisma.session.count({ where }),
        ]);
        res.status(200).json({ sessions, total });
    }
    catch (err) {
        console.error("Sessions list error:", err);
        res.status(500).json((0, apiError_1.apiError)("INTERNAL_ERROR", "Failed to fetch sessions."));
    }
});
exports.default = router;
//# sourceMappingURL=sessions.js.map