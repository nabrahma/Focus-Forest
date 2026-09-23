"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
require("dotenv/config");
const express_1 = __importDefault(require("express"));
const cors_1 = __importDefault(require("cors"));
const cookie_parser_1 = __importDefault(require("cookie-parser"));
const date_fns_1 = require("date-fns");
const path_1 = __importDefault(require("path"));
require("./jobs/leaderboardWorker");
const sessions_1 = __importDefault(require("./routes/sessions"));
const auth_1 = __importDefault(require("./routes/auth"));
const stats_1 = __importDefault(require("./routes/stats"));
const trees_1 = __importDefault(require("./routes/trees"));
const groups_1 = __importDefault(require("./routes/groups"));
const leaderboard_1 = __importDefault(require("./routes/leaderboard"));
const timer_1 = __importDefault(require("./routes/timer"));
const userPreferences_1 = __importDefault(require("./routes/userPreferences"));
const midnightReset_1 = require("./jobs/midnightReset");
const apiError_1 = require("./lib/apiError");
const app = (0, express_1.default)();
// Required: Render runs behind a reverse proxy.
// Without this, express-rate-limit throws ERR_ERL_UNEXPECTED_X_FORWARDED_FOR.
app.set('trust proxy', 1);
const PORT = process.env.PORT ?? 3000;
const allowedOrigins = process.env.APP_URL
    ? process.env.APP_URL.split(",").map((o) => o.trim())
    : [];
if (process.env.NODE_ENV !== "production") {
    allowedOrigins.push("http://localhost:5173", "http://localhost:5174");
}
app.use((0, cors_1.default)({
    origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes(origin)) {
            return callback(null, true);
        }
        callback(new Error(`CORS: origin '${origin}' not allowed`));
    },
    credentials: true,
}));
app.use(express_1.default.json());
app.use((0, cookie_parser_1.default)(process.env.COOKIE_SECRET));
app.get("/health", (_req, res) => {
    res.json({ status: "ok", timestamp: new Date().toISOString() });
});
const requireAdminOrDev = (req, res, next) => {
    if (process.env.NODE_ENV === "production") {
        res.status(403).json((0, apiError_1.apiError)("FORBIDDEN", "Endpoint strictly disabled in production."));
        return;
    }
    const devToken = req.headers.authorization?.replace("Bearer ", "");
    if (!devToken || devToken !== process.env.DEV_SECRET_TOKEN) {
        res.status(403).json((0, apiError_1.apiError)("FORBIDDEN", "Invalid or missing dev token."));
        return;
    }
    next();
};
app.post("/dev/midnight-reset", requireAdminOrDev, async (_req, res) => {
    try {
        await (0, midnightReset_1.runMidnightReset)({ forceAllUsers: true });
        res.json({ ok: true, message: "Midnight reset ran successfully. Check server logs." });
    }
    catch (err) {
        res.status(500).json({ ok: false, error: String(err) });
    }
});
app.post("/dev/reset-tree", requireAdminOrDev, async (req, res) => {
    try {
        const { email } = req.body;
        if (!email) {
            res.status(400).json({ ok: false, error: "email is required" });
            return;
        }
        const { prisma } = await Promise.resolve().then(() => __importStar(require("./lib/prisma")));
        const user = await prisma.user.findUnique({ where: { email } });
        if (!user) {
            res.status(404).json({ ok: false, error: "User not found" });
            return;
        }
        const userLocalTime = (0, date_fns_1.addMinutes)(new Date(), user.utcOffset);
        const currentLocalDay = (0, date_fns_1.startOfDay)(userLocalTime);
        const dateStr = currentLocalDay.toISOString().split("T")[0];
        await prisma.dailyTree.deleteMany({
            where: { userId: user.id, date: currentLocalDay }
        });
        await prisma.session.deleteMany({
            where: {
                userId: user.id,
                createdAt: {
                    gte: (0, date_fns_1.addMinutes)(currentLocalDay, -user.utcOffset),
                    lt: (0, date_fns_1.addMinutes)(currentLocalDay, 24 * 60 - user.utcOffset)
                }
            }
        });
        res.json({ ok: true, message: `Reset tree and sessions for ${email} on ${dateStr}` });
    }
    catch (err) {
        res.status(500).json({ ok: false, error: String(err) });
    }
});
app.use("/api/v1/auth", auth_1.default);
app.use("/api/v1/sessions", sessions_1.default);
app.use("/api/v1/stats", stats_1.default);
app.use("/api/v1/trees", trees_1.default);
app.use("/api/v1/groups", groups_1.default);
app.use("/api/v1/leaderboard", leaderboard_1.default);
app.use("/api/v1/timer", timer_1.default);
app.use("/api/v1/user", userPreferences_1.default);
// Express Monolith: serve the built React app.
// __dirname is <repo>/dist at runtime (tsc outDir), so the client build sits at
// <repo>/client/dist — one level up, not two.
const CLIENT_DIST = path_1.default.resolve(__dirname, "../client/dist");
if (process.env.NODE_ENV === "production" || process.env.SERVE_STATIC === "true") {
    app.use(express_1.default.static(CLIENT_DIST));
}
// API 404 — must come before the SPA fallback so unknown API routes return JSON
// instead of index.html.
app.use("/api", (_req, res) => {
    res.status(404).json((0, apiError_1.apiError)("NOT_FOUND", "Route not found."));
});
if (process.env.NODE_ENV === "production" || process.env.SERVE_STATIC === "true") {
    // NOTE: Express 5 uses path-to-regexp v8, where a bare "*" is no longer a
    // valid path (it throws "Missing parameter name"). Use a RegExp instead.
    app.get(/.*/, (_req, res) => {
        res.sendFile(path_1.default.join(CLIENT_DIST, "index.html"));
    });
}
app.use((_req, res) => {
    res.status(404).json((0, apiError_1.apiError)("NOT_FOUND", "Route not found."));
});
// Global error handler — keeps every failure inside the JSON error envelope.
// Express 5 forwards rejected async handlers here automatically.
app.use((err, _req, res, _next) => {
    if (err?.message?.startsWith("CORS:")) {
        res.status(403).json((0, apiError_1.apiError)("FORBIDDEN", err.message));
        return;
    }
    console.error("Unhandled error:", err);
    if (res.headersSent)
        return;
    res.status(500).json((0, apiError_1.apiError)("INTERNAL_ERROR", "An unexpected error occurred."));
});
app.listen(PORT, () => {
    console.log(`FocusForest API running on http://localhost:${PORT}`);
    console.log(`Environment: ${process.env.NODE_ENV ?? "development"}`);
    (0, midnightReset_1.startMidnightCron)();
});
exports.default = app;
//# sourceMappingURL=index.js.map