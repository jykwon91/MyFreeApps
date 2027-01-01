import { useMemo } from "react";
import { boardPrefs, useBoardPref } from "../lib/boardPrefs";
import type { BoardPins } from "../types/BoardPins";
import type { PinEntry } from "../types/PinEntry";
import { parsePinEntries, pinnedIdsOf, pinsKey, withoutPin, withPins } from "../utils/pinEntries";

/** The lineups pinned for one game, map and side, kept on the phone under the website's own name for them. */
export function usePins(gameSlug: string, mapSlug: string, side: string): BoardPins {
  const key = pinsKey(gameSlug, mapSlug, side);
  const raw = useBoardPref(key);
  const pinnedIds = useMemo(() => pinnedIdsOf(parsePinEntries(raw)), [raw]);
  const save = (entries: readonly PinEntry[]) => boardPrefs.write(key, JSON.stringify(entries));
  return {
    pinnedIds,
    isPinned: (lineupId) => pinnedIds.includes(lineupId),
    pin: (lineupId) => save(withPins(parsePinEntries(boardPrefs.read(key)), [lineupId])),
    pinMany: (lineupIds) => save(withPins(parsePinEntries(boardPrefs.read(key)), lineupIds)),
    unpin: (lineupId) => save(withoutPin(parsePinEntries(boardPrefs.read(key)), lineupId)),
  };
}
