import { Request, Response, NextFunction } from "express";
import { fromNodeHeaders } from "better-auth/node";
import { auth } from "../lib/auth";
import { apiError } from "../lib/apiError";

declare global {
  namespace Express {
    interface Request {
      userId: string;
    }
  }
}

/** Pass on any Set-Cookie Better Auth produced (a refreshed or cleared session). */
export function forwardCookies(res: Response, headers: Headers | null | undefined): void {
  for (const c of headers?.getSetCookie() ?? []) res.append("Set-Cookie", c);
}

/**
 * The signed-in user, from the session cookie (or `Authorization: Bearer
 * <session token>`). Sessions are rows in auth_sessions: one deleted at logout
 * or with the account stops working on the next request.
 */
export async function requireAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { headers, response: session } = await auth.api.getSession({
      headers: fromNodeHeaders(req.headers),
      returnHeaders: true,
    });
    // A session in use is extended once a day; its cookie must follow.
    forwardCookies(res, headers);
    if (!session) {
      res.status(401).json(apiError("UNAUTHORIZED", "Authentication required."));
      return;
    }
    req.userId = session.user.id;
    next();
  } catch (err) {
    console.error("Session check failed:", err);
    res.status(503).json(apiError("SERVICE_UNAVAILABLE", "Couldn't check your session. Please try again."));
  }
}
