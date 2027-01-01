import { RAID_PAGE_COPY } from "@mygamingassistant/api-client/wow/data/raidPageCopy";
import { entryIconAlt } from "@mygamingassistant/api-client/wow/lib/raidLabels";
import type { RaidEntry } from "@mygamingassistant/api-client/wow/types/raid";

/** A player's row as one thing to a screen reader: "3, Test Character 1, Protection Warrior, late, queued". It holds every word the row shows. */
export function raidEntryLabel(entry: RaidEntry): string {
  const parts: string[] = [];
  if (entry.number !== null) parts.push(String(entry.number));
  parts.push(entry.name);
  const spec = entryIconAlt(entry);
  if (spec) parts.push(spec);
  if (entry.late) parts.push(RAID_PAGE_COPY.lateWord);
  if (entry.queued) parts.push(RAID_PAGE_COPY.queuedWord);
  return parts.join(", ");
}
