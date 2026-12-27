import { PINS_KEY_PREFIX } from "../constants/boardPrefs";
import type { PinEntry } from "../types/PinEntry";

/** Where the pins of one game, map and side are kept. */
export function pinsKey(gameSlug: string, mapSlug: string, side: string): string {
  return `${PINS_KEY_PREFIX}.${gameSlug}.${mapSlug}.${side}`;
}

function isPinEntry(value: unknown): value is PinEntry {
  if (typeof value !== "object" || value === null) return false;
  const entry = value as Partial<PinEntry>;
  return typeof entry.lineup_id === "string" && typeof entry.sort_order === "number";
}

/** The pins saved, in the order they were kept; an entry that isn't one, or a repeat of a lineup, is left out. */
export function parsePinEntries(raw: string | null): PinEntry[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const entries: PinEntry[] = [];
    for (const value of parsed) {
      if (isPinEntry(value) && !entries.some((entry) => entry.lineup_id === value.lineup_id)) entries.push(value);
    }
    return entries;
  } catch {
    return [];
  }
}

/** The pinned lineups' ids, first pinned first. */
export function pinnedIdsOf(entries: readonly PinEntry[]): string[] {
  return [...entries].sort((a, b) => a.sort_order - b.sort_order).map((entry) => entry.lineup_id);
}

/** The pins with these lineups added after the ones already there (past the highest order kept, so a gap can't sort one ahead); a lineup that is pinned already keeps its place. */
export function withPins(entries: readonly PinEntry[], lineupIds: readonly string[]): PinEntry[] {
  const next = [...entries];
  let nextOrder = Math.max(-1, ...entries.map((entry) => entry.sort_order)) + 1;
  for (const id of lineupIds) {
    if (!next.some((entry) => entry.lineup_id === id)) next.push({ lineup_id: id, sort_order: nextOrder++ });
  }
  return next;
}

/** The pins without this lineup, the rest renumbered. */
export function withoutPin(entries: readonly PinEntry[], lineupId: string): PinEntry[] {
  return entries.filter((entry) => entry.lineup_id !== lineupId).map((entry, index) => ({ ...entry, sort_order: index }));
}
