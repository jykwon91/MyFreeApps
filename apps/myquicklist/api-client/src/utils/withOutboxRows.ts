import type { Entry } from "../types/entry/entry";
import { parseTimestamp } from "./parseTimestamp";

/**
 * "Just captured" with the notes still on the phone among the server's, newest capture first, so a note sent late
 * from the outbox lands where it was jotted. A note the cache already shows (on its way, or just answered) shows
 * once, as the cache has it.
 */
export function withOutboxRows(cached: readonly Entry[], waiting: readonly Entry[]): Entry[] {
  const shown = new Set(cached.map((entry) => entry.client_id));
  const extra = waiting.filter((entry) => !shown.has(entry.client_id));
  // By the moment, not the text: the server and the phone write the same time differently.
  return [...extra, ...cached].sort((a, b) => parseTimestamp(b.captured_at) - parseTimestamp(a.captured_at));
}
