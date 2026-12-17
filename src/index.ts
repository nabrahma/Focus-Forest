import "dotenv/config";
import express, { Request, Response, NextFunction } from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import path from "path";

import { leaderboardWorker } from "./jobs/leaderboardWorker";
import { leaderboardQueue, redisConnection } from "./lib/queue";
import { prisma } from "./lib/prisma";
import { localDateKey } from "./services/treeService";

import sessionsRouter from "./routes/sessions";
import authRouter from "./routes/auth";
import statsRouter from "./routes/stats";
import treesRouter from "./routes/trees";
import groupsRouter from "./routes/groups";
import leaderboardRouter from "./routes/leaderboard";
import timerRouter from "./routes/timer";
import userPreferencesRouter from "./routes/userPreferences";
import islandRouter from "./routes/island";
import { startMidnightCron, runMidnightReset } from "./jobs/midnightReset";
import { startSessionPush } from "./jobs/sessionPush";
import pushRouter from "./routes/push";
import telemetryRouter from "./routes/telemetry";
import { apiError } from "./lib/apiError";

const app = express();
// Required: Render runs behind a reverse proxy.
// Without this, express-rate-limit throws ERR_ERL_UNEXPECTED_X_FORWARDED_FOR.
app.set('trust proxy', 1);
const PORT = process.env.PORT ?? 3000;
const isProduction = process.env.NODE_ENV === "production";

// Security headers. The CSP matches what the SPA actually loads: its own
// bundles, Google Fonts, inline style attributes (framer-motion / GSAP), and
// avatar images from Supabase storage or the OAuth provider.
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
        fontSrc: ["'self'", "https://fonts.gstatic.com", "data:"],
        imgSrc: ["'self'", "data:", "blob:", "https:"],
        connectSrc: ["'self'"],
        objectSrc: ["'none'"],
        frameAncestors: ["'none'"],
        // Off locally: it would rewrite http://localhost asset URLs to https.
        upgradeInsecureRequests: isProduction ? [] : null,
      },
    },
    strictTransportSecurity: isProduction,
  })
);

const allowedOrigins: string[] = process.env.APP_URL
  ? process.env.APP_URL.split(",").map((o) => o.trim())
  : [];

if (!isProduction) {
  allowedOrigins.push("http://localhost:5173", "http://localhost:5174");
}

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin as string)) {
        return callback(null, true);
      }
      callback(new Error(`CORS: origin '${origin}' not allowed`));
    },
    credentials: true,
  })
);
app.use(express.json());
app.use(cookieParser(process.env.COOKIE_SECRET));

app.get("/health", (_req, res) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

const requireAdminOrDev = (req: Request, res: Response, next: NextFunction) => {
  if (isProduction) {
    res.status(403).json(apiError("FORBIDDEN", "Endpoint strictly disabled in production."));
    return;
  }
  const devToken = req.headers.authorization?.replace("Bearer ", "");
  if (!devToken || devToken !== process.env.DEV_SECRET_TOKEN) {
    res.status(403).json(apiError("FORBIDDEN", "Invalid or missing dev token."));
    return;
  }
  next();
};

app.post("/dev/midnight-reset", requireAdminOrDev, async (_req, res) => {
  try {
    await runMidnightReset({ forceAllUsers: true });
    res.json({ ok: true, message: "Midnight reset ran successfully. Check server logs." });
  } catch (err) {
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
    
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      res.status(404).json({ ok: false, error: "User not found" });
      return;
    }

    // The user's local today — the same key and UTC window the tree uses.
    // (date-fns startOfDay used the *server's* timezone, so this reset the
    // wrong day for anyone not in it.)
    const today = localDateKey(new Date(), user.utcOffset);
    const dateStr = today.toISOString().slice(0, 10);
    const dayStartUtc = new Date(today.getTime() - user.utcOffset * 60_000);

    await prisma.dailyTree.deleteMany({ where: { userId: user.id, date: today } });
    await prisma.session.deleteMany({
      where: {
        userId: user.id,
        createdAt: { gte: dayStartUtc, lt: new Date(dayStartUtc.getTime() + 86_400_000) },
      },
    });

    res.json({ ok: true, message: `Reset tree and sessions for ${email} on ${dateStr}` });
  } catch (err) {
    res.status(500).json({ ok: false, error: String(err) });
  }
});

app.use("/api/v1/auth", authRouter);
app.use("/api/v1/sessions", sessionsRouter);
app.use("/api/v1/stats", statsRouter);
app.use("/api/v1/trees", treesRouter);
app.use("/api/v1/groups", groupsRouter);
app.use("/api/v1/leaderboard", leaderboardRouter);
app.use("/api/v1/timer", timerRouter);
app.use("/api/v1/user", userPreferencesRouter);
app.use("/api/v1/island", islandRouter);
app.use("/api/v1/push", pushRouter);
app.use("/api/v1/telemetry", telemetryRouter);

// Express Monolith: serve the built React app.
// __dirname is <repo>/dist at runtime (tsc outDir), so the client build sits at
// <repo>/client/dist — one level up, not two.
const CLIENT_DIST = path.resolve(__dirname, "../client/dist");

const serveClient = isProduction || process.env.SERVE_STATIC === "true";

if (serveClient) {
  app.use(express.static(CLIENT_DIST));
}

// API 404 — must come before the SPA fallback so unknown API routes return JSON
// instead of index.html.
app.use("/api", (_req, res) => {
  res.status(404).json(apiError("NOT_FOUND", "Route not found."));
});

if (serveClient) {
  // NOTE: Express 5 uses path-to-regexp v8, where a bare "*" is no longer a
  // valid path (it throws "Missing parameter name"). Use a RegExp instead.
  app.get(/.*/, (_req, res) => {
    res.sendFile(path.join(CLIENT_DIST, "index.html"));
  });
}

app.use((_req, res) => {
  res.status(404).json(apiError("NOT_FOUND", "Route not found."));
});

// Global error handler — keeps every failure inside the JSON error envelope.
// Express 5 forwards rejected async handlers here automatically.
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  if (err?.message?.startsWith("CORS:")) {
    res.status(403).json(apiError("FORBIDDEN", err.message));
    return;
  }
  console.error("Unhandled error:", err);
  if (res.headersSent) return;
  res.status(500).json(apiError("INTERNAL_ERROR", "An unexpected error occurred."));
});

const server = app.listen(PORT, () => {
  console.log(`FocusForest API running on http://localhost:${PORT}`);
  console.log(`Environment: ${process.env.NODE_ENV ?? "development"}`);
});
const midnightCron = startMidnightCron();
const sessionPush = startSessionPush();

// Graceful shutdown: hosts send SIGTERM on every deploy. Stop taking work,
// let in-flight requests finish, then close queues and connections so no job
// or DB write is cut off halfway.
let shuttingDown = false;
async function shutdown(signal: string): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`${signal} received — shutting down.`);

  // Hard stop if something hangs.
  setTimeout(() => process.exit(1), 10_000).unref();

  midnightCron.stop();
  sessionPush.stop();
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await Promise.allSettled([leaderboardWorker?.close(), leaderboardQueue?.close()]);
  await Promise.allSettled([redisConnection?.quit(), prisma.$disconnect()]);
  process.exit(0);
}

process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));

export default app;
