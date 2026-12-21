import { canFarm, notAFarmLabel } from "../food/recipeSources";
import type { DropMob } from "../types/recipeSources";

/** Beasts shown before more are asked for: the closest few, so the list stays short. */
export const SKINNING_BEASTS_SHOWN = 4;

export const SKINNING_TEXT = {
  listLabel: "Where to skin it",
  hint: "Where to skin it — the % is the chance per skin.",
  showMore: (hidden: number) => `Show ${hidden} more places to skin`,
} as const;

/** What a beast's row says after its chance: why it is no farm, or that it is too high for the player. */
export function skinningBeastNote(mob: DropMob, level: number | null): string {
  const notAFarm = notAFarmLabel(mob);
  if (notAFarm) return notAFarm;
  return level !== null && !canFarm(mob, level) ? `Too high for level ${level}` : "";
}
