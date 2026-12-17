import { Router, Request, Response } from "express";
import { z } from "zod";
import multer from "multer";
import { fromNodeHeaders } from "better-auth/node";
import { auth } from "../lib/auth";
import { removeMember } from "../services/groupService";
import { prisma, isUniqueViolation } from "../lib/prisma";
import { requireAuth, forwardCookies } from "../middleware/auth";
import { validate } from "../middleware/validate";
import { apiError } from "../lib/apiError";
import { rateLimit } from "express-rate-limit";
import { leaderboardQueue, isRedisReady } from "../lib/queue";
import { ZONE_CHANGE_MS, isZone, offsetOf } from "../lib/timezone";
import { updateSoloLeaderboard } from "../services/leaderboardService";

const router = Router();

// ---------------------------------------------------------------------------
// Sign-in runs on Better Auth (src/lib/auth.ts) inside this API. These routes
// keep the API's own shape and call it on the server; the session lives in an
// httpOnly cookie, never in localStorage (PRD 3.1).
// ---------------------------------------------------------------------------

/** Expire every Better Auth cookie, with the attributes they were set with. */
async function clearAuthCookies(res: Response): Promise<void> {
  const { authCookies } = await auth.$context;
  for (const c of [authCookies.sessionToken, authCookies.sessionData, authCookies.dontRememberToken]) {
    res.clearCookie(c.name, { ...c.attributes, maxAge: undefined, expires: undefined } as Parameters<Response["clearCookie"]>[1]);
  }
}

/** Better Auth's errors carry an HTTP status and a code; anything else is unexpected. */
function authErrorCode(err: unknown): string | undefined {
  const e = err as { body?: { code?: string } } | null;
  return e?.body?.code;
}

/** 503 when the database is unreachable, 500 otherwise — in the standard envelope. */
function sendServerError(res: Response, err: unknown): void {
  const name = (err as { name?: string } | null)?.name;
  if (name === "PrismaClientInitializationError" || name === "PrismaClientKnownRequestError") {
    res.status(503).json(apiError("SERVICE_UNAVAILABLE", "Database connection failed. Please try again."));
  } else {
    res.status(500).json(apiError("INTERNAL_ERROR", "An unexpected error occurred."));
  }
}

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: apiError("RATE_LIMITED", "Too many login attempts, please try again in 15 minutes."),
});

const signupLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: apiError("RATE_LIMITED", "Too many accounts created from this IP, please try again in an hour."),
});

const signupSchema = z.object({
  email: z.string().email().max(254),
  password: z.string().min(8, "Password must be at least 8 characters").max(128),
  name: z.string().trim().min(1).max(50),
  utcOffset: z.number().int().min(-720).max(840).default(0),
  timeZone: z.string().max(64).refine(isZone, "Unknown time zone").optional(),
  // FocusForest is for 13 and over (COPPA / GDPR-K); the signup form asks.
  over13: z.literal(true, { message: "You need to be 13 or older to make an account." }),
});

const publicUser = (u: { id: string; email: string; name: string; avatarUrl: string | null; utcOffset: number }) => ({
  id: u.id,
  email: u.email,
  name: u.name,
  avatarUrl: u.avatarUrl,
  utcOffset: u.utcOffset,
});

const emailTaken = (res: Response) =>
  res.status(409).json(apiError("EMAIL_TAKEN", "An account with this email already exists."));

router.post(
  "/signup",
  signupLimiter,
  validate(signupSchema),
  async (req: Request, res: Response): Promise<void> => {
    const { email, password, name, utcOffset, timeZone } = req.body as z.infer<typeof signupSchema>;
    try {
      const { headers, response } = await auth.api.signUpEmail({
        body: {
          email,
          password,
          name,
          utcOffset: timeZone ? offsetOf(timeZone) : utcOffset,
          timeZone: timeZone ?? undefined,
          // private by default: your name joins the public boards only if you choose
          isPrivate: true,
        },
        headers: fromNodeHeaders(req.headers),
        returnHeaders: true,
      });
      forwardCookies(res, headers);
      const user = await prisma.user.findUniqueOrThrow({ where: { id: response.user.id } });
      res.status(201).json({ user: publicUser(user) });
    } catch (err) {
      const code = authErrorCode(err);
      // Two signups for one address at the same moment: the database's unique
      // email decides, and the loser hears the same as any taken address.
      // (Better Auth reports that unique violation as FAILED_TO_CREATE_USER,
      // so check whether the address now has an account.)
      const raced =
        code === "FAILED_TO_CREATE_USER" &&
        (await prisma.user.count({ where: { email: email.toLowerCase() } }).catch(() => 0)) > 0;
      if (code?.startsWith("USER_ALREADY_EXISTS") || raced || isUniqueViolation(err)) {
        emailTaken(res);
        return;
      }
      if (code === "PASSWORD_TOO_SHORT" || code === "PASSWORD_TOO_LONG" || code === "INVALID_EMAIL") {
        res.status(400).json(apiError("VALIDATION_ERROR", "Check your email and password."));
        return;
      }
      console.error("Signup Error:", err);
      sendServerError(res, err);
    }
  }
);

const loginSchema = z.object({
  email: z.string().email().max(254),
  password: z.string().min(1).max(128),
});

router.post(
  "/login",
  loginLimiter,
  validate(loginSchema),
  async (req: Request, res: Response): Promise<void> => {
    const { email, password } = req.body as z.infer<typeof loginSchema>;
    try {
      const { headers, response } = await auth.api.signInEmail({
        body: { email, password },
        headers: fromNodeHeaders(req.headers),
        returnHeaders: true,
      });
      const user = await prisma.user.findUnique({ where: { id: response.user.id } });
      if (!user) {
        res.status(401).json(apiError("INVALID_CREDENTIALS", "Incorrect email or password."));
        return;
      }
      forwardCookies(res, headers);
      res.status(200).json({ user: publicUser(user) });
    } catch (err) {
      if (authErrorCode(err) === "INVALID_EMAIL_OR_PASSWORD") {
        res.status(401).json(apiError("INVALID_CREDENTIALS", "Incorrect email or password."));
        return;
      }
      console.error("Login Error:", err);
      sendServerError(res, err);
    }
  }
);

// ---------------------------------------------------------------------------
// POST /auth/refresh
// The client calls this after a 401 before giving up. A session lasts 30 days
// and is extended while in use, so this only confirms (and extends) a live
// one; an ended session stays ended.
// ---------------------------------------------------------------------------
router.post("/refresh", async (req: Request, res: Response): Promise<void> => {
  try {
    const { headers, response: session } = await auth.api.getSession({
      headers: fromNodeHeaders(req.headers),
      query: { disableCookieCache: true },
      returnHeaders: true,
    });
    forwardCookies(res, headers);
    const user = session && (await prisma.user.findUnique({ where: { id: session.user.id } }));
    if (!user) {
      await clearAuthCookies(res);
      res.status(401).json(apiError("UNAUTHORIZED", "Session expired. Please log in again."));
      return;
    }
    res.status(200).json({ user: publicUser(user) });
  } catch (err) {
    console.error("Refresh Error:", err);
    sendServerError(res, err);
  }
});

// Ends this session (its row is deleted, so the cookie is dead everywhere) and
// clears the cookie. Works with an already-expired session too.
router.post("/logout", async (req: Request, res: Response): Promise<void> => {
  try {
    const { headers } = await auth.api.signOut({ headers: fromNodeHeaders(req.headers), returnHeaders: true });
    forwardCookies(res, headers);
  } catch {
    // no session to end
  }
  await clearAuthCookies(res);
  res.status(200).json({ message: "Logged out" });
});

router.get(
  "/me",
  requireAuth,
  async (req: Request, res: Response): Promise<void> => {
    try {
      const user = await prisma.user.findUnique({
        where: { id: req.userId },
      });

      if (!user) {
        res.status(404).json(apiError("USER_NOT_FOUND", "User not found."));
        return;
      }

      res.status(200).json({
        id: user.id,
        email: user.email,
        name: user.name,
        avatarUrl: user.avatarUrl,
        phone: user.phone,
        authProvider: user.auth_provider,
        utcOffset: user.utcOffset,
        isPrivate: user.isPrivate,
        default_variant: user.default_variant,
        createdAt: user.createdAt,
      });
    } catch (err: any) {
      console.error("Me Error:", err);
      sendServerError(res, err);
    }
  }
);

/** Where a user's uploaded picture is served (versioned, so it can be cached for good). */
const AVATAR_PATH = "/api/v1/auth/avatar/";
const avatarUrlFor = (userId: string) => `${AVATAR_PATH}${userId}?v=${Date.now()}`;

const updateProfileSchema = z.object({
  name: z.string().min(1).max(50).optional(),
  // Only a picture uploaded through POST /avatar (checked to be your own in
  // the route), or null to clear. An arbitrary URL would be rendered to every
  // group member and on the leaderboard — a tracking pixel at minimum.
  avatarUrl: z
    .string()
    .max(200)
    .refine((url) => url.startsWith(AVATAR_PATH), "Upload avatars through /auth/avatar.")
    .nullable()
    .optional(),
  isPrivate: z.boolean().optional(),
  // Minutes east of UTC (IST = 330). Zod strips unknown keys, so leaving this
  // out meant every utcOffset update was silently discarded — OAuth and phone
  // sign-ups are created at 0 and would reset their tree at the wrong hour.
  utcOffset: z.number().int().min(-720).max(840).optional(),
  timeZone: z.string().max(64).refine(isZone, "Unknown time zone").optional(),
  default_variant: z.enum(['sprint', 'classic', 'deep_work', 'flow', 'custom']).optional(),
});

router.patch(
  "/profile",
  requireAuth,
  validate(updateProfileSchema),
  async (req: Request, res: Response): Promise<void> => {
    try {
      const updates = req.body as z.infer<typeof updateProfileSchema>;
      const userId = req.userId!;

      const currentUser = await prisma.user.findUnique({
        where: { id: userId },
        select: { isPrivate: true, utcOffset: true, timeZone: true, offsetChangedAt: true },
      });

      if (!currentUser) {
        res.status(404).json(apiError("USER_NOT_FOUND", "User not found."));
        return;
      }

      const wasPrivate = currentUser.isPrivate;
      const willBePublic = updates.isPrivate === false && wasPrivate;

      // The day's boundary: from the IANA zone when given (daylight saving
      // in the same zone always follows), otherwise the raw offset. A move to
      // a different zone or offset (travel) is honoured at most once every
      // 20 hours, so nobody can hop zones to save a streak or grow two days.
      if (updates.avatarUrl && !updates.avatarUrl.startsWith(`${AVATAR_PATH}${userId}?`)) {
        res.status(400).json(apiError("VALIDATION_ERROR", "Upload avatars through /auth/avatar."));
        return;
      }
      if (updates.avatarUrl === null) await prisma.avatar.deleteMany({ where: { userId } });

      const { timeZone, utcOffset, ...rest } = updates;
      const data: Record<string, unknown> = { ...rest };
      const wanted = timeZone ? offsetOf(timeZone) : utcOffset;
      const sameZone = !!timeZone && timeZone === currentUser.timeZone;
      const moving = wanted !== undefined && wanted !== currentUser.utcOffset;
      const mayMove = !currentUser.offsetChangedAt || Date.now() - currentUser.offsetChangedAt.getTime() > ZONE_CHANGE_MS;
      // the zone is only recorded when its offset may follow: otherwise asking
      // again with the same zone would count as daylight saving and skip the wait
      const allowed = sameZone || mayMove || !moving;
      if (timeZone && allowed) data.timeZone = timeZone;
      if (moving && allowed) {
        data.utcOffset = wanted;
        if (!sameZone) data.offsetChangedAt = new Date();
      }

      const user = await prisma.user.update({
        where: { id: userId },
        data,
      });

      if (willBePublic) {
        // Queue the leaderboard sync when Redis is up; fall back to an inline
        // update so going public still takes effect without it (and a Redis
        // outage cannot hang the request).
        if (leaderboardQueue && isRedisReady()) {
          await leaderboardQueue.add("sync-user", { userId }, {
            attempts: 3,
            backoff: { type: "exponential", delay: 1000 }
          });
        } else {
          await updateSoloLeaderboard(userId).catch((e) =>
            console.error("Inline leaderboard sync failed:", e)
          );
        }
      }

      res.status(200).json({
        id: user.id,
        email: user.email,
        name: user.name,
        avatarUrl: user.avatarUrl,
        phone: user.phone,
        authProvider: user.auth_provider,
        utcOffset: user.utcOffset,
        isPrivate: user.isPrivate,
        default_variant: user.default_variant,
        createdAt: user.createdAt,
      });
    } catch (err: any) {
      console.error("Profile Error:", err);
      sendServerError(res, err);
    }
  }
);
const avatarUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024 }, // 2MB max
  fileFilter: (_req, file, cb) => {
    const allowed = ['image/jpeg', 'image/png', 'image/webp']
    if (allowed.includes(file.mimetype)) {
      cb(null, true)
    } else {
      cb(new Error('Only JPEG, PNG, and WebP images are allowed'))
    }
  }
});

router.post('/avatar', requireAuth, avatarUpload.single('avatar'), async (req: Request, res: Response) => {
  try {
    const userId = req.userId!;
    const file = req.file;
    if (!file) {
      res.status(400).json(apiError('NO_FILE', 'No image file provided.'));
      return;
    }
    await prisma.avatar.upsert({
      where: { userId },
      create: { userId, data: new Uint8Array(file.buffer), contentType: file.mimetype },
      update: { data: new Uint8Array(file.buffer), contentType: file.mimetype },
    });
    const url = avatarUrlFor(userId);
    await prisma.user.update({ where: { id: userId }, data: { avatarUrl: url } });
    res.status(200).json({ status: 'success', data: { avatar_url: url } });
  } catch (err) {
    console.error('Avatar upload error:', err);
    sendServerError(res, err);
  }
});

// GET /api/v1/auth/avatar/:userId — public, like the picture on a board. The
// stored type is one of the three image types multer allowed; nosniff (helmet)
// and a sandboxing CSP keep a mislabelled file from being run as a page.
router.get('/avatar/:userId', async (req: Request, res: Response) => {
  const userId = String(req.params.userId);
  if (!/^[0-9a-f-]{36}$/i.test(userId)) {
    res.status(404).end();
    return;
  }
  try {
    const avatar = await prisma.avatar.findUnique({ where: { userId } });
    if (!avatar) {
      res.status(404).end();
      return;
    }
    res.setHeader('Content-Type', avatar.contentType);
    res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
    // The URL carries ?v=<upload time>, so a new picture gets a new URL.
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.end(Buffer.from(avatar.data));
  } catch (err) {
    console.error('Avatar read error:', err);
    res.status(503).end();
  }
});

router.use((err: any, req: Request, res: Response, next: any) => {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      res.status(400).json(apiError('FILE_TOO_LARGE', 'Image must be under 2MB.'));
      return;
    }
    res.status(400).json(apiError('UPLOAD_ERROR', err.message));
    return;
  }
  if (err.message === 'Only JPEG, PNG, and WebP images are allowed') {
    res.status(400).json(apiError('INVALID_FILE_TYPE', err.message));
    return;
  }
  next(err);
});

// ---------------------------------------------------------------------------
// GET /api/v1/auth/export
// Everything FocusForest keeps about you, as one JSON file (GDPR art. 20).
// ---------------------------------------------------------------------------
router.get("/export", requireAuth, async (req: Request, res: Response): Promise<void> => {
  const userId = req.userId!;
  const [user, sessions, trees, streak, island, groups, likesGiven, pushDevices] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId } }),
    prisma.session.findMany({ where: { userId }, orderBy: { createdAt: "asc" } }),
    prisma.dailyTree.findMany({ where: { userId }, orderBy: { date: "asc" } }),
    prisma.streak.findUnique({ where: { userId } }),
    prisma.island.findUnique({ where: { userId } }),
    prisma.groupMember.findMany({ where: { userId }, include: { group: { select: { id: true, name: true } } } }),
    prisma.islandLike.findMany({ where: { likerId: userId } }),
    prisma.pushSubscription.count({ where: { userId } }),
  ]);
  if (!user) {
    res.status(404).json(apiError("USER_NOT_FOUND", "User not found."));
    return;
  }
  res.setHeader("Content-Disposition", `attachment; filename="focusforest-${new Date().toISOString().slice(0, 10)}.json"`);
  res.json({ exportedAt: new Date().toISOString(), user, sessions, trees, streak, island, groups, likesGiven, pushDevices });
});

// ---------------------------------------------------------------------------
// DELETE /api/v1/auth/account   body: { confirm: "DELETE" }
// Gone for good: squads are left properly first (an admin hands the squad on,
// a last member closes it), then the account and every row of yours.
// ---------------------------------------------------------------------------
router.delete("/account", requireAuth, async (req: Request, res: Response): Promise<void> => {
  if (req.body?.confirm !== "DELETE") {
    res.status(400).json(apiError("VALIDATION_ERROR", 'Send { "confirm": "DELETE" } to delete your account.'));
    return;
  }
  const userId = req.userId!;
  try {
    const memberships = await prisma.groupMember.findMany({ where: { userId }, select: { groupId: true } });
    for (const m of memberships) await removeMember(m.groupId, userId, userId);
    // Cascades to every row of yours, sign-in included: password hash,
    // sessions (signed out everywhere at once) and picture.
    await prisma.user.delete({ where: { id: userId } });
    await clearAuthCookies(res);
    res.status(200).json({ ok: true });
  } catch (err) {
    console.error("Account deletion failed:", err);
    res.status(500).json(apiError("INTERNAL_ERROR", "We couldn't delete your account. Try again, or contact us."));
  }
});

export default router;
