import { QUALITY_LABELS } from "@mygamingassistant/api-client/wow/data/itemQualityStyles";
import { CHARACTER_COPY } from "@mygamingassistant/api-client/wow/data/character/characterCopy";
import { characterItemQuality } from "@mygamingassistant/api-client/wow/lib/character/characterItemQuality";
import { knownItemLevel } from "@mygamingassistant/api-client/wow/lib/character/knownItemLevel";
import type { CharacterItem } from "@mygamingassistant/api-client/wow/types/character/characterItem";

/** A gear row read out: its quality in words first, since the name only shows it as a colour. */
export function characterSlotLabel(slot: string, item: CharacterItem): string {
  const level = knownItemLevel(item.item_level);
  return [
    QUALITY_LABELS[characterItemQuality(item.quality)],
    item.name,
    slot,
    ...(level === null ? [] : [CHARACTER_COPY.itemLevelLine(level)]),
    ...item.stats.map((stat) => stat.text),
    ...(item.durability_low ? [CHARACTER_COPY.repairSoon] : []),
  ].join(", ");
}
