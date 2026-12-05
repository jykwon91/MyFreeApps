import { QUALITY_LABELS } from "@mygamingassistant/api-client/wow/data/itemQualityStyles";
import { CHARACTER_COPY } from "@mygamingassistant/api-client/wow/data/character/characterCopy";
import { characterItemQuality } from "@mygamingassistant/api-client/wow/lib/character/characterItemQuality";
import type { CharacterItem } from "@mygamingassistant/api-client/wow/types/character/characterItem";

/** A gear row read out: its quality in words first, since the name only shows it as a colour. */
export function characterSlotLabel(slot: string, item: CharacterItem): string {
  return [
    QUALITY_LABELS[characterItemQuality(item.quality)],
    item.name,
    slot,
    CHARACTER_COPY.itemLevelLine(item.item_level),
    ...item.stats.map((stat) => stat.text),
    ...(item.durability_low ? [CHARACTER_COPY.repairSoon] : []),
  ].join(", ");
}
