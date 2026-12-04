import type { TamableBeast } from "../../types/hunterPets/tamableBeast";

/** How many of the listed beasts the Forever client has met. */
export function countSeenBeasts(beasts: readonly TamableBeast[]): number {
  return beasts.filter((beast) => beast.seenOn !== null).length;
}
