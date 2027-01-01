import type { Entry } from "../types/entry/entry";
import { parseTimestamp } from "./parseTimestamp";

/**
 * Whether `incoming` is at least as new as `cached` (by the server's
 * updated_at), so it may replace it. If either time can't be read, the
 * server's copy wins.
 */
export function isNewerOrSame(incoming: Entry, cached: Entry): boolean {
  const incomingAt = parseTimestamp(incoming.updated_at);
  const cachedAt = parseTimestamp(cached.updated_at);
  if (Number.isNaN(incomingAt) || Number.isNaN(cachedAt)) return true;
  return incomingAt >= cachedAt;
}
