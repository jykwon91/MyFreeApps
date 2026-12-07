import { notAFarmLabel } from "../../food/recipeSources";
import { ITEM_SOURCES_COPY } from "../../data/itemPages/itemSourcesCopy";
import type { DropMob } from "../../types/recipeSources";

/** The line over a drop's mob list: how many drop it and which to farm first. */
export function dropMobsHeading(count: number, farmable: number, level: number | null): string {
  if (count === 1) return "Drops from";
  if (level === null) return `Drops from ${count} mobs, best to farm first`;
  if (farmable === 0) return `Drops from ${count} mobs, none you can farm at level ${level} yet`;
  return `Drops from ${count} mobs, highest drop chance you can farm at level ${level} first`;
}

/** "Rare spawn" / "Too high for level 20" / "". */
export function dropMobNote(mob: Pick<DropMob, "kind">, tooHigh: boolean, level: number | null): string {
  const notAFarm = notAFarmLabel(mob);
  if (notAFarm) return notAFarm;
  return tooHigh && level !== null ? ITEM_SOURCES_COPY.tooHighFor(level) : "";
}
