import { GEAR_COPY } from "../../data/gear/gearCopy";
import { gearHeading } from "../../gear/gearHeading";
import type { GearDataState } from "../../types/gearDataState";
import type { GearPageRanking } from "../../types/gearPageRanking";
import type { GearSettings } from "../../types/gearSettings";

/** What the Best gear tables are doing, in words: loading, failed, waiting for a level, or the heading of the ranking shown. */
export function gearStatusMessage(settings: GearSettings, state: GearDataState, { ranking, level, leveling }: GearPageRanking): string {
  if (state.status === "error") return GEAR_COPY.itemsLoadStatus;
  if (level === null) return GEAR_COPY.enterLevelStatus;
  if (ranking) return gearHeading(settings, level, leveling);
  return GEAR_COPY.loadingItems;
}
