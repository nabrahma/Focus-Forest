// =============================================================================
// routes/telemetry.ts — crash reports from the app, so breakage is seen, not guessed
//
//   POST /api/v1/telemetry/error   { message, stack?, url?, release?, kind? }
//
// No account needed (a crash on the sign-in page matters too) and nothing
// personal kept: no user id, no IP stored, query strings cut from the page URL,
// every field trimmed. Reports go to the server log as one JSON line, where the
// host's log search can count and alert on them. Rate-limited per address and
// overall, in memory: enough for one server; a shared store would be needed
// behind several.
// =============================================================================

import { Router, Request, Response } from "express";
import { z } from "zod";

const router = Router();

const PER_ADDRESS = 20; // reports per address per window
const OVERALL = 600; // reports per window from everyone
const WINDOW_MS = 10 * 60_000;

const hits = new Map<string, { n: number; until: number }>();
let overall = { n: 0, until: 0 };

/** True when this address (and everyone) is still under the limit. Exported for tests. */
export function allowReport(address: string, now = Date.now()): boolean {
  if (now > overall.until) overall = { n: 0, until: now + WINDOW_MS };
  if (overall.n >= OVERALL) return false;
  const h = hits.get(address);
  if (!h || now > h.until) {
    if (hits.size > 5000) hits.clear(); // never grows without bound
    hits.set(address, { n: 1, until: now + WINDOW_MS });
  } else if (h.n >= PER_ADDRESS) return false;
  else h.n++;
  overall.n++;
  return true;
}

const reportSchema = z.object({
  message: z.string().min(1).max(2000),
  stack: z.string().max(8000).optional(),
  url: z.string().max(500).optional(),
  release: z.string().max(40).optional(),
  kind: z.enum(["error", "rejection", "render"]).optional(),
});

/** The page without its query or hash: those can carry tokens or a task's words. */
const pageOf = (url?: string) => {
  if (!url) return undefined;
  try {
    return new URL(url).pathname;
  } catch {
    return url.split(/[?#]/)[0].slice(0, 200);
  }
};

router.post("/error", (req: Request, res: Response): void => {
  if (!allowReport(req.ip ?? "unknown")) {
    res.status(429).end();
    return;
  }
  const parsed = reportSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).end();
    return;
  }
  const r = parsed.data;
  console.warn(
    JSON.stringify({
      type: "client_error",
      kind: r.kind ?? "error",
      message: r.message.slice(0, 500),
      stack: r.stack?.split("\n").slice(0, 12).join("\n"),
      page: pageOf(r.url),
      release: r.release,
      agent: String(req.headers["user-agent"] ?? "").slice(0, 160),
    })
  );
  res.status(204).end();
});

export default router;
