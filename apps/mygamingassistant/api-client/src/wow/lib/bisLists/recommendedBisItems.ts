import { PRE_RAID_LEVEL } from "../../data/gear/gearPageConfig";
import { GEAR_VIEW } from "../../data/gear/gearViews";
import { BIS_LIST_PHASE } from "../../data/bisLists/bisListPhases";
import { rankLeveling, rankPreRaid } from "../../gear/rankGear";
import { startingBisItems } from "./startingBisItems";
import type { BisListItems } from "../../types/bisLists/bisListItems";
import type { RecommendedFor } from "../../types/bisLists/recommendedFor";
import type { ClientItem } from "../../types/clientItem";
import type { GearData } from "../../types/gearData";
import type { GearSettings } from "../../types/gearSettings";

/**
 * The Best gear picks a new list starts from: the leveling table at the
 * chosen level for a Leveling list, else the level-60 pre-raid table (raids
 * aren't ranked, so a Raid list starts from pre-raid too). PvP gear is left out.
 */
export function recommendedBisItems(items: readonly ClientItem[], gear: GearData, target: RecommendedFor): BisListItems {
  const leveling = target.phase === BIS_LIST_PHASE.leveling;
  const settings: GearSettings = {
    classId: target.classId,
    specId: target.specId,
    level: leveling ? target.level : PRE_RAID_LEVEL,
    faction: target.faction,
    view: leveling ? GEAR_VIEW.leveling : GEAR_VIEW.preraid,
    includePvp: false,
  };
  const ranking = leveling ? rankLeveling(items, gear, settings, target.level) : rankPreRaid(items, gear, settings);
  return startingBisItems(ranking);
}
