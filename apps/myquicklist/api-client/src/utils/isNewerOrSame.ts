import type { Entry } from "../types/entry/entry";

/** Whether `incoming` is at least as new as `cached` (by the server's updated_at), so it may replace it. */
export function isNewerOrSame(incoming: Entry, cached: Entry): boolean {
  return Date.parse(incoming.updated_at) >= Date.parse(cached.updated_at);
}
