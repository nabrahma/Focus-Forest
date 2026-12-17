import { Router, Request, Response } from "express";
import { z } from "zod";
import multer from "multer";
import { supabaseAdmin, supabaseAnon } from "../lib/supabase";
import { removeMember } from "../services/groupService";
import { prisma } from "../lib/prisma";
import { requireAuth } from "../middleware/auth";
import { validate } from "../middleware/validate";
import { apiError } from "../lib/apiError";
import { rateLimit } from "express-rate-limit";
import { leaderboardQueue, isRedisReady } from "../lib/queue";
import { revokeToken } from "../lib/tokenBlocklist";
import { ZONE_CHANGE_MS, isZone, offsetOf } from "../lib/timezone";
import { updateSoloLeaderboard } from "../services/leaderboardService";

const router = Router();

// ---------------------------------------------------------------------------
// Session cookies — PRD 3.1: JWTs live in httpOnly cookies, never localStorage.
//
// One definition for every route so login, OAuth and logout cannot drift apart.
// sameSite is "lax" rather than "strict": the client always reaches the API
// same-origin (Vite proxy in dev, the Express monolith / Vercel rewrite in
// production), and "strict" would drop the cookie on the OAuth redirect back
// from Google. clearCookie must be given the *same* attributes or the browser
// keeps the original cookie.
// ---------------------------------------------------------------------------
const ACCESS_TOKEN_MAX_AGE = 60 * 60 * 1000; // 1 hour — matches Supabase
const REFRESH_TOKEN_MAX_AGE = 7 * 24 * 60 * 60 * 1000; // 7 days

const cookieBaseOptions = () => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
});

function setSessionCookies(res: Response, accessToken: string, refreshToken: string): void {
  res.cookie("sb-access-token", accessToken, {
    ...cookieBaseOptions(),
    maxAge: ACCESS_TOKEN_MAX_AGE,
  });
  res.cookie("sb-refresh-token", refreshToken, {
    ...cookieBaseOptions(),
    maxAge: REFRESH_TOKEN_MAX_AGE,
  });
}

function clearSessionCookies(res: Response): void {
  res.clearCookie("sb-access-token", cookieBaseOptions());
  res.clearCookie("sb-refresh-token", cookieBaseOptions());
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
  email: z.string().email(),
  password: z.string().min(8, "Password must be at least 8 characters"),
  name: z.string().min(1).max(50),
  utcOffset: z.number().int().min(-720).max(840).default(0),
  timeZone: z.string().max(64).refine(isZone, "Unknown time zone").optional(),
  // FocusForest is for 13 and over (COPPA / GDPR-K); the signup form asks.
  over13: z.literal(true, { message: "You need to be 13 or older to make an account." }),
});

// Google OAuth and phone OTP routes were removed: the client has both turned
// off, and leaving them live exposed an SMS-sending endpoint (cost abuse) and
// logged phone numbers and emails. Restore them from git history alongside a
// client flow when those sign-in methods are actually shipped.

router.post(
  "/signup",
  signupLimiter,
  validate(signupSchema),
  async (req: Request, res: Response): Promise<void> => {
    try {
      const { email, password, name, utcOffset, timeZone } = req.body as z.infer<typeof signupSchema>;

      const { data, error } = await supabaseAdmin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
      });

      if (error) {
        if (error.message.toLowerCase().includes("already") || error.status === 422) {
          res.status(409).json(apiError("EMAIL_TAKEN", "An account with this email already exists."));
          return;
        }
        res.status(500).json(apiError("INTERNAL_ERROR", "Failed to create account. Please try again."));
        return;
      }

      const authUser = data.user;

      // Without this rollback a failed insert left an auth account with no
      // profile: every retry then hit EMAIL_TAKEN and login hit "profile not
      // found", locking the address out for good.
      let user;
      try {
        user = await prisma.user.create({
          data: {
            id: authUser.id,
            email,
            name,
            utcOffset: timeZone ? offsetOf(timeZone) : utcOffset,
            timeZone: timeZone ?? null,
            // private by default: your name joins the public boards only if you choose
            isPrivate: true,
          },
        });
      } catch (createErr) {
        await supabaseAdmin.auth.admin.deleteUser(authUser.id).catch((e) =>
          console.error("Signup rollback failed:", e)
        );
        throw createErr;
      }

      const { data: session, error: loginError } = await supabaseAnon.auth.signInWithPassword({
        email,
        password,
      });

      if (loginError || !session.session) {
        res.status(201).json({
          user: {
            id: user.id,
            email: user.email,
            name: user.name,
            avatarUrl: user.avatarUrl,
            utcOffset: user.utcOffset,
          },
        });
        return;
      }

      setSessionCookies(res, session.session.access_token, session.session.refresh_token);

      res.status(201).json({
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          avatarUrl: user.avatarUrl,
          utcOffset: user.utcOffset,
        },
      });
    } catch (err: any) {
      console.error("Signup Error:", err);
      sendServerError(res, err);
    }
  }
);

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

router.post(
  "/login",
  loginLimiter,
  validate(loginSchema),
  async (req: Request, res: Response): Promise<void> => {
    try {
      const { email, password } = req.body as z.infer<typeof loginSchema>;

      const { data, error } = await supabaseAnon.auth.signInWithPassword({
        email,
        password,
      });

      if (error || !data.session) {
        res.status(401).json(apiError("INVALID_CREDENTIALS", "Incorrect email or password."));
        return;
      }

      const user = await prisma.user.findUnique({
        where: { id: data.user.id },
      });

      if (!user) {
        res.status(401).json(apiError("UNAUTHORIZED", "User profile not found."));
        return;
      }

      setSessionCookies(res, data.session.access_token, data.session.refresh_token);

      res.status(200).json({
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          avatarUrl: user.avatarUrl,
        },
      });
    } catch (err: any) {
      console.error("Login Error:", err);
      sendServerError(res, err);
    }
  }
);

// ---------------------------------------------------------------------------
// POST /auth/refresh
// Exchanges the sb-refresh-token cookie for a fresh access token.
//
// Supabase access tokens expire after an hour. Without this the cookie simply
// went stale and the user was bounced to the login screen mid-session, with a
// perfectly valid refresh token sitting unused in a second cookie.
// ---------------------------------------------------------------------------
router.post(
  "/refresh",
  async (req: Request, res: Response): Promise<void> => {
    try {
      const refreshToken = req.cookies?.["sb-refresh-token"];

      if (!refreshToken) {
        res.status(401).json(apiError("UNAUTHORIZED", "No refresh token."));
        return;
      }

      const { data, error } = await supabaseAnon.auth.refreshSession({
        refresh_token: refreshToken,
      });

      if (error || !data.session || !data.user) {
        clearSessionCookies(res);
        res.status(401).json(apiError("UNAUTHORIZED", "Session expired. Please log in again."));
        return;
      }

      setSessionCookies(res, data.session.access_token, data.session.refresh_token);

      const user = await prisma.user.findUnique({ where: { id: data.user.id } });

      if (!user) {
        clearSessionCookies(res);
        res.status(401).json(apiError("UNAUTHORIZED", "User profile not found."));
        return;
      }

      res.status(200).json({
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          avatarUrl: user.avatarUrl,
          utcOffset: user.utcOffset,
        },
      });
    } catch (err) {
      console.error("Refresh Error:", err);
      res.status(500).json(apiError("INTERNAL_ERROR", "An unexpected error occurred."));
    }
  }
);

router.post(
  "/logout",
  requireAuth,
  async (req: Request, res: Response): Promise<void> => {
    try {
      const token = req.cookies["sb-access-token"] || req.headers.authorization?.slice(7);
      if (token) await revokeToken(token);
      
      clearSessionCookies(res);

      res.status(200).json({ message: "Logged out" });
    } catch (err: any) {
      console.error("Logout Error:", err);
      sendServerError(res, err);
    }
  }
);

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

const AVATAR_URL_PREFIX = `${process.env.SUPABASE_URL}/storage/v1/object/public/avatars/`;

const updateProfileSchema = z.object({
  name: z.string().min(1).max(50).optional(),
  // Only images in our own avatars bucket (what POST /avatar returns), or null
  // to clear. An arbitrary URL would be rendered to every group member and on
  // the leaderboard — a tracking pixel at minimum.
  avatarUrl: z
    .string()
    .refine((url) => url.startsWith(AVATAR_URL_PREFIX), "Upload avatars through /auth/avatar.")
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

let avatarBucketReady: Promise<void> | null = null;

/** Creates the public avatars bucket on first upload; cached for the process. */
function ensureAvatarBucket(): Promise<void> {
  avatarBucketReady ??= (async () => {
    const { data: buckets } = await supabaseAdmin.storage.listBuckets();
    if (!buckets?.some((b) => b.name === "avatars")) {
      await supabaseAdmin.storage.createBucket("avatars", { public: true });
    }
  })().catch((err) => {
    avatarBucketReady = null; // retry on the next upload
    throw err;
  });
  return avatarBucketReady;
}

router.post('/avatar', requireAuth, avatarUpload.single('avatar'), async (req: Request, res: Response, next: any) => {
  try {
    const userId = req.userId!;
    const file = req.file;

    if (!file) {
      res.status(400).json(apiError('NO_FILE', 'No image file provided.'));
      return;
    }

    await ensureAvatarBucket();

    const filePath = `${userId}`;

    await supabaseAdmin.storage.from('avatars').remove([filePath]);

    const { error: uploadError } = await supabaseAdmin.storage
      .from('avatars')
      .upload(filePath, file.buffer, {
        contentType: file.mimetype,
        upsert: true
      });

    if (uploadError) {
      console.error('Supabase upload error:', uploadError);
      res.status(500).json(apiError('UPLOAD_FAILED', 'Failed to upload avatar.'));
      return;
    }

    const { data: urlData } = supabaseAdmin.storage
      .from('avatars')
      .getPublicUrl(filePath);

    const publicUrl = `${urlData.publicUrl}?t=${Date.now()}`;

    await prisma.user.update({
      where: { id: userId },
      data: { avatarUrl: publicUrl }
    });

    res.status(200).json({ status: 'success', data: { avatar_url: publicUrl } });
  } catch (err) {
    console.error('Avatar upload error:', err);
    res.status(500).json(apiError('INTERNAL_ERROR', 'An unexpected error occurred.'));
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
// a last member closes it), then the sign-in and every row of yours.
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
    const { error } = await supabaseAdmin.auth.admin.deleteUser(userId);
    if (error && !/not.?found/i.test(error.message)) throw error;
    await prisma.user.delete({ where: { id: userId } }).catch(() => undefined);
    clearSessionCookies(res);
    res.status(200).json({ ok: true });
  } catch (err) {
    console.error("Account deletion failed:", err);
    res.status(500).json(apiError("INTERNAL_ERROR", "We couldn't delete your account. Try again, or contact us."));
  }
});

export default router;
