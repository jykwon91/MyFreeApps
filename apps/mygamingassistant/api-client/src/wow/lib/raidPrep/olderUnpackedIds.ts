import { supplyUnpackedId, supplyUnpackedPrefix } from "./raidPrepIds";
import type { RaidPrepKey } from "../../types/raidPrep/raidPrepKey";

/** The saved "not packed" ids of one supply for bags files other than the one at `savedAt`: they no longer mean anything. */
export function olderUnpackedIds(raid: RaidPrepKey, itemId: number, savedAt: number, ticked: ReadonlySet<string>): string[] {
  const current = supplyUnpackedId(raid, itemId, savedAt);
  const prefix = supplyUnpackedPrefix(raid, itemId);
  return [...ticked].filter((id) => id.startsWith(prefix) && id !== current);
}
