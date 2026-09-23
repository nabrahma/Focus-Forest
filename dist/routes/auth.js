"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const zod_1 = require("zod");
const multer_1 = __importDefault(require("multer"));
const supabase_1 = require("../lib/supabase");
const prisma_1 = require("../lib/prisma");
const auth_1 = require("../middleware/auth");
const validate_1 = require("../middleware/validate");
const apiError_1 = require("../lib/apiError");
const express_rate_limit_1 = __importDefault(require("express-rate-limit"));
const queue_1 = require("../lib/queue");
const tokenBlocklist_1 = require("../lib/tokenBlocklist");
const leaderboardService_1 = require("../services/leaderboardService");
const router = (0, express_1.Router)();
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
    sameSite: "lax",
    path: "/",
});
function setSessionCookies(res, accessToken, refreshToken) {
    res.cookie("sb-access-token", accessToken, {
        ...cookieBaseOptions(),
        maxAge: ACCESS_TOKEN_MAX_AGE,
    });
    res.cookie("sb-refresh-token", refreshToken, {
        ...cookieBaseOptions(),
        maxAge: REFRESH_TOKEN_MAX_AGE,
    });
}
function clearSessionCookies(res) {
    res.clearCookie("sb-access-token", cookieBaseOptions());
    res.clearCookie("sb-refresh-token", cookieBaseOptions());
}
const loginLimiter = (0, express_rate_limit_1.default)({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: true,
    legacyHeaders: false,
    message: (0, apiError_1.apiError)("RATE_LIMITED", "Too many login attempts, please try again in 15 minutes."),
});
const signupLimiter = (0, express_rate_limit_1.default)({
    windowMs: 60 * 60 * 1000,
    limit: 20,
    standardHeaders: true,
    legacyHeaders: false,
    message: (0, apiError_1.apiError)("RATE_LIMITED", "Too many accounts created from this IP, please try again in an hour."),
});
const signupSchema = zod_1.z.object({
    email: zod_1.z.string().email(),
    password: zod_1.z.string().min(8, "Password must be at least 8 characters"),
    name: zod_1.z.string().min(1).max(50),
    utcOffset: zod_1.z.number().int().min(-720).max(840).default(0),
});
// ── NEW OAUTH / OTP SCHEMAS & LIMITERS ────────────────────────────────────────
const googleCallbackSchema = zod_1.z.object({
    code: zod_1.z.string().min(1, "Authorization code is required"),
});
const phoneOtpSchema = zod_1.z.object({
    phone: zod_1.z.string().regex(/^\+[1-9]\d{6,14}$/, "Invalid phone number format"),
});
const verifyOtpSchema = zod_1.z.object({
    phone: zod_1.z.string().regex(/^\+[1-9]\d{6,14}$/, "Invalid phone number format"),
    otp: zod_1.z.string().length(6, "OTP must be 6 digits"),
});
const otpSendLimiter = (0, express_rate_limit_1.default)({
    windowMs: 60 * 1000,
    limit: 3,
    standardHeaders: true,
    legacyHeaders: false,
    message: (0, apiError_1.apiError)("RATE_LIMITED", "Too many OTP requests. Try again in a minute."),
});
const otpVerifyLimiter = (0, express_rate_limit_1.default)({
    windowMs: 15 * 60 * 1000,
    limit: 5,
    standardHeaders: true,
    legacyHeaders: false,
    message: (0, apiError_1.apiError)("RATE_LIMITED", "Too many attempts. Try again later."),
});
// ── GOOGLE OAUTH ROUTES ──────────────────────────────────────────────────────
/**
 * 1. SUPABASE DASHBOARD CONFIGURATION (MANUAL STEP):
 * - Go to Supabase Dashboard -> Authentication -> Providers -> Enable "Google"
 * - Add Google Client ID & Secret
 * - Set Google Authorized Redirect URI: https://<project>.supabase.co/auth/v1/callback
 * - Add http://localhost:5173/auth/callback to "Redirect URLs" under Authentication -> URL Configuration
 */
router.post("/google", async (req, res) => {
    try {
        const redirectTo = process.env.GOOGLE_REDIRECT_URL ||
            `${process.env.CLIENT_URL || "http://localhost:5173"}/auth/callback`;
        const { data, error } = await supabase_1.supabaseAdmin.auth.signInWithOAuth({
            provider: "google",
            options: {
                redirectTo,
                queryParams: {
                    access_type: "offline",
                    prompt: "consent",
                },
                // IMPORTANT: skipBrowserRedirect=true so Supabase returns the URL
                // instead of trying to redirect (we're server-side)
                skipBrowserRedirect: true,
            },
        });
        if (error || !data.url) {
            console.error("Google OAuth initiation error:", error);
            res.status(400).json((0, apiError_1.apiError)("OAUTH_INIT_FAILED", "Failed to initiate Google sign-in."));
            return;
        }
        res.status(200).json({
            status: "success",
            data: { url: data.url },
        });
    }
    catch (err) {
        console.error("Google OAuth error:", err);
        res.status(500).json((0, apiError_1.apiError)("INTERNAL_ERROR", "An unexpected error occurred."));
    }
});
router.post("/callback", (0, validate_1.validate)(googleCallbackSchema), async (req, res) => {
    try {
        const { code } = req.body;
        // NOTE: exchangeCodeForSession requires the PKCE verifier that was stored
        // in the browser during the OAuth initiation. When using supabaseAnon
        // server-side the verifier won't exist — Supabase will likely reject this.
        // The /token-callback route below handles the more reliable hash-fragment flow.
        const { data, error } = await supabase_1.supabaseAnon.auth.exchangeCodeForSession(code);
        if (error) {
            console.error("OAuth /callback code exchange error:", error.message);
            res.status(401).json((0, apiError_1.apiError)("AUTH_FAILED", "Failed to authenticate with Google. " + error.message));
            return;
        }
        const { session, user: supabaseUser } = data;
        if (!session || !supabaseUser) {
            res.status(401).json((0, apiError_1.apiError)("AUTH_FAILED", "Authentication failed."));
            return;
        }
        let user = await prisma_1.prisma.user.findUnique({
            where: { id: supabaseUser.id },
        });
        if (!user) {
            user = await prisma_1.prisma.user.create({
                data: {
                    id: supabaseUser.id,
                    email: supabaseUser.email || "",
                    name: supabaseUser.user_metadata?.full_name ||
                        supabaseUser.user_metadata?.name ||
                        supabaseUser.email?.split("@")[0] ||
                        "User",
                    avatarUrl: supabaseUser.user_metadata?.avatar_url ||
                        supabaseUser.user_metadata?.picture ||
                        null,
                    utcOffset: 0,
                    default_variant: "classic",
                    auth_provider: "google",
                },
            });
            // NOTE: no streak row is seeded here. upsertStreak() creates it on the
            // user's first completed session — seeding one with lastActiveDate =
            // today made that first day look "already counted" and pinned the
            // streak at 0.
        }
        else {
            if (!user.avatarUrl && supabaseUser.user_metadata?.avatar_url) {
                await prisma_1.prisma.user.update({
                    where: { id: user.id },
                    data: { avatarUrl: supabaseUser.user_metadata.avatar_url },
                });
            }
        }
        setSessionCookies(res, session.access_token, session.refresh_token);
        res.status(200).json({
            status: "success",
            data: {
                user: {
                    id: user.id,
                    email: user.email,
                    name: user.name,
                    avatarUrl: user.avatarUrl,
                    phone: user.phone,
                    authProvider: user.auth_provider,
                },
            },
        });
    }
    catch (err) {
        console.error("OAuth callback error:", err);
        res.status(500).json((0, apiError_1.apiError)("INTERNAL_ERROR", "An unexpected error occurred."));
    }
});
// ── TOKEN-CALLBACK: receives hash-fragment tokens from browser PKCE flow ───────
const tokenCallbackSchema = zod_1.z.object({
    access_token: zod_1.z.string().min(1, "access_token is required"),
    refresh_token: zod_1.z.string().min(1, "refresh_token is required"),
});
router.post("/token-callback", (0, validate_1.validate)(tokenCallbackSchema), async (req, res) => {
    console.log("\n🔑 /token-callback hit");
    try {
        const { access_token, refresh_token } = req.body;
        console.log("🔑 Step 1: tokens received — access_token present:", !!access_token, "| refresh_token present:", !!refresh_token);
        // Step 2: Verify the access token with Supabase Admin
        console.log("🔑 Step 2: calling supabaseAdmin.auth.getUser...");
        const { data: { user: supabaseUser }, error } = await supabase_1.supabaseAdmin.auth.getUser(access_token);
        console.log("🔑 Step 2 done — userId:", supabaseUser?.id, "| error:", error?.message ?? "none");
        if (error || !supabaseUser) {
            console.warn("🔑 Step 2 FAILED — invalid token:", error?.message);
            res.status(401).json((0, apiError_1.apiError)("INVALID_TOKEN", "Invalid or expired token."));
            return;
        }
        // Step 3: Look up or create user in Prisma DB (with explicit 8s timeout)
        const dbTimeout = new Promise((_, reject) => setTimeout(() => reject(Object.assign(new Error("Database connection timeout (ETIMEDOUT)"), { name: "PrismaClientUnknownRequestError" })), 8000));
        console.log("🔑 Step 3: prisma.user.findUnique for id:", supabaseUser.id);
        let user = await Promise.race([
            prisma_1.prisma.user.findUnique({ where: { id: supabaseUser.id } }),
            dbTimeout,
        ]);
        console.log("🔑 Step 3 done — existing user:", !!user);
        if (!user) {
            console.log("🔑 Step 4: creating new user in DB...");
            user = await prisma_1.prisma.user.create({
                data: {
                    id: supabaseUser.id,
                    email: supabaseUser.email || "",
                    name: supabaseUser.user_metadata?.full_name ||
                        supabaseUser.user_metadata?.name ||
                        supabaseUser.email?.split("@")[0] ||
                        "User",
                    avatarUrl: supabaseUser.user_metadata?.avatar_url ||
                        supabaseUser.user_metadata?.picture ||
                        null,
                    utcOffset: 0,
                    default_variant: "classic",
                    auth_provider: "google",
                },
            });
            console.log("🔑 Step 4 done — user created:", user.id);
            console.log("🔑 Step 4b: creating initial streak...");
            // NOTE: no streak row is seeded here. upsertStreak() creates it on the
            // user's first completed session — seeding one with lastActiveDate =
            // today made that first day look "already counted" and pinned the
            // streak at 0.
            console.log("🔑 Step 4b done");
        }
        else {
            // Update avatar from Google if user doesn't have one yet
            if (!user.avatarUrl && supabaseUser.user_metadata?.avatar_url) {
                console.log("🔑 Step 4 (existing): updating avatar...");
                await prisma_1.prisma.user.update({
                    where: { id: user.id },
                    data: { avatarUrl: supabaseUser.user_metadata.avatar_url },
                });
                user = { ...user, avatarUrl: supabaseUser.user_metadata.avatar_url };
            }
        }
        // Step 5: Set httpOnly cookies
        console.log("🔑 Step 5: setting cookies...");
        setSessionCookies(res, access_token, refresh_token);
        console.log("🔑 Step 6: sending 200 response for user:", user.email);
        return res.status(200).json({
            status: "success",
            data: {
                user: {
                    id: user.id,
                    email: user.email,
                    name: user.name,
                    avatarUrl: user.avatarUrl,
                    phone: user.phone,
                    authProvider: user.auth_provider,
                },
            },
        });
    }
    catch (err) {
        // Log the full error so we can diagnose exactly where it crashed
        console.error("\n🔑 ❌ /token-callback CRASH at step above ↑");
        console.error("🔑 Error name:", err?.name);
        console.error("🔑 Error code:", err?.code);
        console.error("🔑 Error message:", err?.message);
        // Prisma DB connection errors (can't reach Supabase Postgres from local network)
        const isPrismaErr = err?.name === "PrismaClientInitializationError" ||
            err?.name === "PrismaClientKnownRequestError" ||
            err?.name === "PrismaClientUnknownRequestError" ||
            String(err?.code ?? "").startsWith("P") ||
            String(err?.message ?? "").includes("ETIMEDOUT") ||
            String(err?.message ?? "").includes("ECONNREFUSED") ||
            String(err?.message ?? "").includes("socket") ||
            String(err?.message ?? "").includes("Can't reach database");
        if (isPrismaErr) {
            console.error("🔑 Prisma/DB error — DB may be unreachable from this network (port 6543 blocked?)");
            res.status(503).json({ status: "error", code: "SERVICE_UNAVAILABLE", message: "Database connection failed. Please try again." });
            return;
        }
        res.status(500).json((0, apiError_1.apiError)("INTERNAL_ERROR", "An unexpected error occurred."));
    }
});
// ── PHONE OTP ROUTES ──────────────────────────────────────────────────────────
/**
 * 2. SUPABASE DASHBOARD CONFIGURATION (MANUAL STEP):
 * - Go to Supabase Dashboard -> Authentication -> Providers -> Enable "Phone"
 * - Select Twilio as Provider
 * - Configure Twilio Account SID, Auth Token, and Messaging Service SID
 */
router.post("/phone/send-otp", otpSendLimiter, (0, validate_1.validate)(phoneOtpSchema), async (req, res) => {
    try {
        const { phone } = req.body;
        console.log('📱 OTP request for:', phone);
        const { error } = await supabase_1.supabaseAdmin.auth.signInWithOtp({
            phone: phone,
        });
        if (error) {
            console.error('📱 Supabase OTP error:', error.message, error.status);
            res.status(400).json((0, apiError_1.apiError)("OTP_SEND_FAILED", error.message || "Failed to send OTP. Please try again."));
            return;
        }
        console.log('📱 OTP sent successfully to:', phone);
        res.status(200).json({
            status: "success",
            message: "OTP sent successfully.",
        });
    }
    catch (err) {
        console.error("Phone OTP error:", err);
        res.status(500).json((0, apiError_1.apiError)("INTERNAL_ERROR", "An unexpected error occurred."));
    }
});
router.post("/phone/verify-otp", otpVerifyLimiter, (0, validate_1.validate)(verifyOtpSchema), async (req, res) => {
    try {
        const { phone, otp } = req.body;
        const { data, error } = await supabase_1.supabaseAnon.auth.verifyOtp({
            phone: phone,
            token: otp,
            type: "sms",
        });
        if (error) {
            console.error("OTP verification error:", error);
            res.status(401).json((0, apiError_1.apiError)("INVALID_OTP", "Invalid or expired OTP. Please try again."));
            return;
        }
        const { session, user: supabaseUser } = data;
        if (!session || !supabaseUser) {
            res.status(401).json((0, apiError_1.apiError)("AUTH_FAILED", "Authentication failed."));
            return;
        }
        let user = await prisma_1.prisma.user.findUnique({
            where: { id: supabaseUser.id },
        });
        if (!user) {
            user = await prisma_1.prisma.user.create({
                data: {
                    id: supabaseUser.id,
                    email: supabaseUser.phone || "",
                    name: `User${supabaseUser.phone?.slice(-4) || ""}`,
                    avatarUrl: null,
                    phone: supabaseUser.phone,
                    utcOffset: 0,
                    default_variant: "classic",
                    auth_provider: "phone",
                },
            });
            // NOTE: no streak row is seeded here. upsertStreak() creates it on the
            // user's first completed session — seeding one with lastActiveDate =
            // today made that first day look "already counted" and pinned the
            // streak at 0.
        }
        setSessionCookies(res, session.access_token, session.refresh_token);
        res.status(200).json({
            status: "success",
            data: {
                user: {
                    id: user.id,
                    email: user.email,
                    name: user.name,
                    avatarUrl: user.avatarUrl,
                    phone: user.phone,
                    authProvider: user.auth_provider,
                },
            },
        });
    }
    catch (err) {
        console.error("Phone verify error:", err);
        res.status(500).json((0, apiError_1.apiError)("INTERNAL_ERROR", "An unexpected error occurred."));
    }
});
router.post("/signup", signupLimiter, (0, validate_1.validate)(signupSchema), async (req, res) => {
    try {
        const { email, password, name, utcOffset } = req.body;
        const { data, error } = await supabase_1.supabaseAdmin.auth.admin.createUser({
            email,
            password,
            email_confirm: true,
        });
        if (error) {
            if (error.message.toLowerCase().includes("already") || error.status === 422) {
                res.status(409).json((0, apiError_1.apiError)("EMAIL_TAKEN", "An account with this email already exists."));
                return;
            }
            res.status(500).json((0, apiError_1.apiError)("INTERNAL_ERROR", "Failed to create account. Please try again."));
            return;
        }
        const authUser = data.user;
        const user = await prisma_1.prisma.user.create({
            data: {
                id: authUser.id,
                email,
                name,
                utcOffset,
            },
        });
        const { data: session, error: loginError } = await supabase_1.supabaseAnon.auth.signInWithPassword({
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
    }
    catch (err) {
        console.error("Signup Error:", err);
        if (err?.name === "PrismaClientInitializationError" || err?.name === "PrismaClientKnownRequestError") {
            res.status(503).json({ status: "error", code: "SERVICE_UNAVAILABLE", message: "Database connection failed. Please try again." });
        }
        else {
            res.status(500).json({ status: "error", code: "INTERNAL_ERROR", message: "An unexpected error occurred." });
        }
    }
});
const loginSchema = zod_1.z.object({
    email: zod_1.z.string().email(),
    password: zod_1.z.string().min(1),
});
router.post("/login", loginLimiter, (0, validate_1.validate)(loginSchema), async (req, res) => {
    try {
        const { email, password } = req.body;
        const { data, error } = await supabase_1.supabaseAnon.auth.signInWithPassword({
            email,
            password,
        });
        if (error || !data.session) {
            res.status(401).json((0, apiError_1.apiError)("INVALID_CREDENTIALS", "Incorrect email or password."));
            return;
        }
        const user = await prisma_1.prisma.user.findUnique({
            where: { id: data.user.id },
        });
        if (!user) {
            res.status(401).json((0, apiError_1.apiError)("UNAUTHORIZED", "User profile not found."));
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
    }
    catch (err) {
        console.error("Login Error:", err);
        if (err?.name === "PrismaClientInitializationError" || err?.name === "PrismaClientKnownRequestError") {
            res.status(503).json({ status: "error", code: "SERVICE_UNAVAILABLE", message: "Database connection failed. Please try again." });
        }
        else {
            res.status(500).json({ status: "error", code: "INTERNAL_ERROR", message: "An unexpected error occurred." });
        }
    }
});
// ---------------------------------------------------------------------------
// POST /auth/refresh
// Exchanges the sb-refresh-token cookie for a fresh access token.
//
// Supabase access tokens expire after an hour. Without this the cookie simply
// went stale and the user was bounced to the login screen mid-session, with a
// perfectly valid refresh token sitting unused in a second cookie.
// ---------------------------------------------------------------------------
router.post("/refresh", async (req, res) => {
    try {
        const refreshToken = req.cookies?.["sb-refresh-token"];
        if (!refreshToken) {
            res.status(401).json((0, apiError_1.apiError)("UNAUTHORIZED", "No refresh token."));
            return;
        }
        const { data, error } = await supabase_1.supabaseAnon.auth.refreshSession({
            refresh_token: refreshToken,
        });
        if (error || !data.session || !data.user) {
            clearSessionCookies(res);
            res.status(401).json((0, apiError_1.apiError)("UNAUTHORIZED", "Session expired. Please log in again."));
            return;
        }
        setSessionCookies(res, data.session.access_token, data.session.refresh_token);
        const user = await prisma_1.prisma.user.findUnique({ where: { id: data.user.id } });
        if (!user) {
            clearSessionCookies(res);
            res.status(401).json((0, apiError_1.apiError)("UNAUTHORIZED", "User profile not found."));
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
    }
    catch (err) {
        console.error("Refresh Error:", err);
        res.status(500).json((0, apiError_1.apiError)("INTERNAL_ERROR", "An unexpected error occurred."));
    }
});
router.post("/logout", auth_1.requireAuth, async (req, res) => {
    try {
        const token = req.cookies["sb-access-token"] || req.headers.authorization?.slice(7);
        if (token)
            await (0, tokenBlocklist_1.revokeToken)(token);
        clearSessionCookies(res);
        res.status(200).json({ message: "Logged out" });
    }
    catch (err) {
        console.error("Logout Error:", err);
        if (err?.name === "PrismaClientInitializationError" || err?.name === "PrismaClientKnownRequestError") {
            res.status(503).json({ status: "error", code: "SERVICE_UNAVAILABLE", message: "Database connection failed. Please try again." });
        }
        else {
            res.status(500).json({ status: "error", code: "INTERNAL_ERROR", message: "An unexpected error occurred." });
        }
    }
});
router.get("/me", auth_1.requireAuth, async (req, res) => {
    try {
        const user = await prisma_1.prisma.user.findUnique({
            where: { id: req.userId },
        });
        if (!user) {
            res.status(404).json((0, apiError_1.apiError)("USER_NOT_FOUND", "User not found."));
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
    }
    catch (err) {
        console.error("Me Error:", err);
        if (err?.name === "PrismaClientInitializationError" || err?.name === "PrismaClientKnownRequestError") {
            res.status(503).json({ status: "error", code: "SERVICE_UNAVAILABLE", message: "Database connection failed. Please try again." });
        }
        else {
            res.status(500).json({ status: "error", code: "INTERNAL_ERROR", message: "An unexpected error occurred." });
        }
    }
});
const updateProfileSchema = zod_1.z.object({
    name: zod_1.z.string().min(1).max(50).optional(),
    avatarUrl: zod_1.z.string().nullable().optional(),
    isPrivate: zod_1.z.boolean().optional(),
    // Minutes east of UTC (IST = 330). Zod strips unknown keys, so leaving this
    // out meant every utcOffset update was silently discarded — OAuth and phone
    // sign-ups are created at 0 and would reset their tree at the wrong hour.
    utcOffset: zod_1.z.number().int().min(-720).max(840).optional(),
    default_variant: zod_1.z.enum(['sprint', 'classic', 'deep_work', 'flow', 'custom']).optional(),
});
router.patch("/profile", auth_1.requireAuth, (0, validate_1.validate)(updateProfileSchema), async (req, res) => {
    try {
        const updates = req.body;
        const userId = req.userId;
        const currentUser = await prisma_1.prisma.user.findUnique({
            where: { id: userId },
            select: { isPrivate: true },
        });
        if (!currentUser) {
            res.status(404).json((0, apiError_1.apiError)("USER_NOT_FOUND", "User not found."));
            return;
        }
        const wasPrivate = currentUser.isPrivate;
        const willBePublic = updates.isPrivate === false && wasPrivate;
        const user = await prisma_1.prisma.user.update({
            where: { id: userId },
            data: updates,
        });
        if (willBePublic) {
            // Queue the leaderboard sync when Redis is available; fall back to an
            // inline update so going public still takes effect without it.
            if (queue_1.leaderboardQueue) {
                await queue_1.leaderboardQueue.add("sync-user", { userId }, {
                    attempts: 3,
                    backoff: { type: "exponential", delay: 1000 }
                });
            }
            else {
                await (0, leaderboardService_1.updateSoloLeaderboard)(userId).catch((e) => console.error("Inline leaderboard sync failed:", e));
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
    }
    catch (err) {
        console.error("Profile Error:", err);
        if (err?.name === "PrismaClientInitializationError" || err?.name === "PrismaClientKnownRequestError") {
            res.status(503).json({ status: "error", code: "SERVICE_UNAVAILABLE", message: "Database connection failed. Please try again." });
        }
        else {
            res.status(500).json({ status: "error", code: "INTERNAL_ERROR", message: "An unexpected error occurred." });
        }
    }
});
const avatarUpload = (0, multer_1.default)({
    storage: multer_1.default.memoryStorage(),
    limits: { fileSize: 2 * 1024 * 1024 }, // 2MB max
    fileFilter: (_req, file, cb) => {
        const allowed = ['image/jpeg', 'image/png', 'image/webp'];
        if (allowed.includes(file.mimetype)) {
            cb(null, true);
        }
        else {
            cb(new Error('Only JPEG, PNG, and WebP images are allowed'));
        }
    }
});
router.post('/avatar', auth_1.requireAuth, avatarUpload.single('avatar'), async (req, res, next) => {
    try {
        const userId = req.userId;
        const file = req.file;
        if (!file) {
            res.status(400).json({ status: 'error', code: 'NO_FILE', message: 'No image file provided.' });
            return;
        }
        const { data: buckets } = await supabase_1.supabaseAdmin.storage.listBuckets();
        const avatarBucket = buckets?.find(b => b.name === 'avatars');
        if (!avatarBucket) {
            await supabase_1.supabaseAdmin.storage.createBucket('avatars', { public: true });
        }
        const filePath = `${userId}`;
        await supabase_1.supabaseAdmin.storage.from('avatars').remove([filePath]);
        const { error: uploadError } = await supabase_1.supabaseAdmin.storage
            .from('avatars')
            .upload(filePath, file.buffer, {
            contentType: file.mimetype,
            upsert: true
        });
        if (uploadError) {
            console.error('Supabase upload error:', uploadError);
            res.status(500).json({ status: 'error', code: 'UPLOAD_FAILED', message: 'Failed to upload avatar.' });
            return;
        }
        const { data: urlData } = supabase_1.supabaseAdmin.storage
            .from('avatars')
            .getPublicUrl(filePath);
        const publicUrl = `${urlData.publicUrl}?t=${Date.now()}`;
        await prisma_1.prisma.user.update({
            where: { id: userId },
            data: { avatarUrl: publicUrl }
        });
        res.status(200).json({ status: 'success', data: { avatar_url: publicUrl } });
    }
    catch (err) {
        console.error('Avatar upload error:', err);
        res.status(500).json({ status: 'error', code: 'INTERNAL_ERROR', message: 'An unexpected error occurred.' });
    }
});
router.use((err, req, res, next) => {
    if (err instanceof multer_1.default.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
            res.status(400).json({ status: 'error', code: 'FILE_TOO_LARGE', message: 'Image must be under 2MB.' });
            return;
        }
        res.status(400).json({ status: 'error', code: 'UPLOAD_ERROR', message: err.message });
        return;
    }
    if (err.message === 'Only JPEG, PNG, and WebP images are allowed') {
        res.status(400).json({ status: 'error', code: 'INVALID_FILE_TYPE', message: err.message });
        return;
    }
    next(err);
});
exports.default = router;
//# sourceMappingURL=auth.js.map