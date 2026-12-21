import { canFarm, notAFarmLabel } from "../food/recipeSources";
import type { DropMob } from "../types/recipeSources";

/** What a beast's row says after its chance: why it is no farm, or that it is too high for the player. */
export function skinningBeastNote(mob: DropMob, level: number | null): string {
  const notAFarm = notAFarmLabel(mob);
  if (notAFarm) return notAFarm;
  return level !== null && !canFarm(mob, level) ? `Too high for level ${level}` : "";
}
