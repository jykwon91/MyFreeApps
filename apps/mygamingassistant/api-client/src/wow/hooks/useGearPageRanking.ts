import { useMemo } from "react";
import { PRE_RAID_LEVEL } from "../data/gear/gearPageConfig";
import { GEAR_VIEW } from "../data/gear/gearViews";
import { rankLeveling, rankPreRaid } from "../gear/rankGear";
import type { GearDataState } from "../types/gearDataState";
import type { GearPageRanking } from "../types/gearPageRanking";
import type { GearRanking } from "../types/gearRanking";
import type { GearSettings } from "../types/gearSettings";
import { useCharacterSkills } from "./useCharacterSkills";

/** The Best gear page's "While leveling" or "Level 60 (pre-raid)" ranking for these settings: the top items per slot. */
export function useGearPageRanking(settings: GearSettings, state: GearDataState): GearPageRanking {
  const leveling = settings.view === GEAR_VIEW.leveling;
  const level = leveling ? settings.level : PRE_RAID_LEVEL;
  const skills = useCharacterSkills(settings.classId);
  const ranking = useMemo<GearRanking | null>(() => {
    if (state.status !== "ready" || level === null) return null;
    const items = state.list.items;
    return leveling ? rankLeveling(items, state.gear, settings, level, undefined, skills) : rankPreRaid(items, state.gear, settings);
  }, [state, settings, leveling, level, skills]);
  return { ranking, level, leveling };
}
