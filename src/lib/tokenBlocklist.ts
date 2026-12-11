import { createHash } from "crypto";
import jwt from "jsonwebtoken";
import { redisConnection, isRedisReady } from "./queue";

/**
 * Revoked-token blocklist.
 *
 * Supabase access tokens do NOT carry a `jti` claim — keying the blocklist on
 * one meant every revocation silently no-opped and logout never invalidated the
 * token. We key on a SHA-256 digest of the token itself instead (never the raw
 * token, which would put a live credential in Redis), with a TTL that expires
 * the entry exactly when the token itself expires.
 *
 * Without Redis (unconfigured, or mid-outage) this degrades to a no-op: the
 * cookie is still cleared on logout, the token simply remains valid until it
 * expires. It must never block a request waiting for Redis to come back.
 */

const PREFIX = "bl:";
const DEFAULT_TTL_SECONDS = 60 * 60; // Supabase access tokens default to 1 hour

function keyFor(token: string): string {
  return PREFIX + createHash("sha256").update(token).digest("hex");
}

function ttlFor(token: string): number {
  try {
    const decoded = jwt.decode(token) as jwt.JwtPayload | null;
    if (decoded?.exp) {
      const seconds = Math.ceil(decoded.exp - Date.now() / 1000);
      return seconds > 0 ? seconds : 0;
    }
  } catch {
    // fall through to the default
  }
  return DEFAULT_TTL_SECONDS;
}

export async function revokeToken(token: string): Promise<void> {
  if (!redisConnection || !isRedisReady()) return;
  try {
    const ttl = ttlFor(token);
    if (ttl <= 0) return; // already expired — nothing to revoke
    await redisConnection.setex(keyFor(token), ttl, "revoked");
  } catch (err) {
    console.error("Token revocation failed:", err);
  }
}

export async function isTokenRevoked(token: string): Promise<boolean> {
  if (!redisConnection || !isRedisReady()) return false;
  try {
    const exists = await redisConnection.exists(keyFor(token));
    return exists === 1;
  } catch (err) {
    // Fail open — Redis being down must not lock every user out.
    console.error("Redis blocklist check failure:", err);
    return false;
  }
}
