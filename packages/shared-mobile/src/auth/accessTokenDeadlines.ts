import { readJwtPayload } from "@platform/core/utils/readJwtPayload";
import { ACCESS_TOKEN_RENEWAL_MARGIN_MS, ACCESS_TOKEN_TRANSIT_MARGIN_MS } from "../constants/session";
import type { AccessTokenDeadlines } from "../types/AccessTokenDeadlines";

/**
 * The deadlines of a token received at `receivedAt`. Goes by how long the server made it last, not by its
 * expiry time, which a phone with a wrong clock would misread. Never, for one that doesn't say.
 */
export function accessTokenDeadlines(token: string, receivedAt: number): AccessTokenDeadlines {
  const claims = readJwtPayload(token);
  const issuedAt = claims?.iat;
  const expiresAt = claims?.exp;
  if (typeof issuedAt !== "number" || typeof expiresAt !== "number") {
    return { renewAt: Number.POSITIVE_INFINITY, usableUntil: Number.POSITIVE_INFINITY };
  }
  const lifetimeMs = (expiresAt - issuedAt) * 1000;
  // Never less than half of a very short one, or it would be due the moment it arrived.
  const afterAllBut = (marginMs: number) => receivedAt + Math.max(lifetimeMs - marginMs, lifetimeMs / 2);
  return { renewAt: afterAllBut(ACCESS_TOKEN_RENEWAL_MARGIN_MS), usableUntil: afterAllBut(ACCESS_TOKEN_TRANSIT_MARGIN_MS) };
}
