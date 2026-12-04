import { readJwtPayload } from "@platform/core/utils/readJwtPayload";
import { ACCESS_TOKEN_RENEWAL_MARGIN_MS } from "../constants/session";

/**
 * When a token received at `receivedAt` should be replaced. Goes by how long the server made it last,
 * not by its expiry time, which a phone with a wrong clock would misread. Never, for one that doesn't say.
 */
export function accessTokenRenewalTime(token: string, receivedAt: number): number {
  const claims = readJwtPayload(token);
  const issuedAt = claims?.iat;
  const expiresAt = claims?.exp;
  if (typeof issuedAt !== "number" || typeof expiresAt !== "number") return Number.POSITIVE_INFINITY;
  const lifetimeMs = (expiresAt - issuedAt) * 1000;
  // Half of a very short one, or it would be due the moment it arrived.
  return receivedAt + Math.max(lifetimeMs - ACCESS_TOKEN_RENEWAL_MARGIN_MS, lifetimeMs / 2);
}
