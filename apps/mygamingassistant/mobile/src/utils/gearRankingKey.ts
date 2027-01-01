import type { GearRanking } from "@mygamingassistant/api-client/wow/types/gearRanking";

const KEY_SEED = 17;
const KEY_MULTIPLIER = 31;
/** The largest prime below 2^31, so the key stays an exact integer. */
const KEY_MODULUS = 2_147_483_647;

const mix = (key: number, itemId: number): number => (key * KEY_MULTIPLIER + itemId) % KEY_MODULUS;

/** A number that changes when the items a ranking shows do, so a result that changes under a control can be read again though its heading says the same. */
export function gearRankingKey(ranking: GearRanking | null): number {
  if (!ranking) return 0;
  let key = KEY_SEED;
  for (const slot of ranking.slots) {
    for (const ranked of slot.top) key = mix(key, ranked.item.id);
    key = mix(key, slot.nextUpgrade?.item.id ?? 0);
    for (const ranked of slot.unknownEpics) key = mix(key, ranked.item.id);
  }
  return key;
}
