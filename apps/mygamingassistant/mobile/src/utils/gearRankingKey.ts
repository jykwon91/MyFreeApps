import type { GearRanking } from "@mygamingassistant/api-client/wow/types/gearRanking";

/** A number that changes when the items a ranking shows do, so a result that changes under a control can be read again though its heading says the same. */
export function gearRankingKey(ranking: GearRanking | null): number {
  if (!ranking) return 0;
  let key = 17;
  for (const slot of ranking.slots) {
    for (const ranked of slot.top) key = (key * 31 + ranked.item.id) % 2_147_483_647;
    key = (key * 31 + (slot.nextUpgrade?.item.id ?? 0)) % 2_147_483_647;
    for (const ranked of slot.unknownEpics) key = (key * 31 + ranked.item.id) % 2_147_483_647;
  }
  return key;
}
