import { WOW_REGIONS } from "../../data/wowRegions";
import type { WowRegion } from "../../types/wowRegion";

/** "Americas", "Europe", … — how a region reads in a card and in what Claude is told. */
export function regionLabel(region: WowRegion): string {
  return WOW_REGIONS.find((r) => r.value === region)?.label ?? region;
}
