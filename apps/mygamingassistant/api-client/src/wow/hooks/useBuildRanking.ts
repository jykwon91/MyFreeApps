import { useMemo } from "react";
import { PRE_RAID_LEVEL } from "../data/gear/gearPageConfig";
import { rankLeveling, rankPreRaid } from "../gear/rankGear";
import { playstyleScorer } from "../lib/builds/playstyleScorer";
import { slotChoices } from "../lib/builds/slotChoices";
import type { SearchStat } from "../lib/builds/statSearchWeights";
import type { PlaceSeeker } from "../types/builds/placeSeeker";
import type { PlaystyleId } from "../types/builds/playstyleId";
import type { SlotChoices } from "../types/builds/slotChoices";
import type { GearDataState } from "../types/gearDataState";
import type { GearRanking } from "../types/gearRanking";
import type { GearSettings } from "../types/gearSettings";
import { useCharacterSkills } from "./useCharacterSkills";

interface BuildRanking {
  /** Null until the item data is ready, and with no level. */
  ranking: GearRanking | null;
  choices: readonly SlotChoices[];
  /** Null with no level. */
  seeker: PlaceSeeker | null;
  /** Under level 60: the leveling table. */
  leveling: boolean;
}

/** The playstyle's slot-by-slot ranking for these settings, and what is built from it (the shopping list's slots and the one looking). */
export function useBuildRanking(settings: GearSettings, state: GearDataState, playstyle: PlaystyleId, stat: SearchStat): BuildRanking {
  const { level, faction, classId } = settings;
  const leveling = level !== null && level < PRE_RAID_LEVEL;
  const skills = useCharacterSkills(classId);
  const ranking = useMemo(() => {
    if (state.status !== "ready" || level === null) return null;
    const score = playstyleScorer(playstyle, settings, leveling, stat);
    if (leveling) return rankLeveling(state.list.items, state.gear, settings, level, score, skills);
    return rankPreRaid(state.list.items, state.gear, settings, score);
  }, [state, settings, level, leveling, playstyle, stat, skills]);
  const choices = useMemo(() => (ranking ? slotChoices(ranking) : []), [ranking]);
  const seeker = useMemo(() => (level === null ? null : { faction, classId, level }), [faction, classId, level]);
  return { ranking, choices, seeker, leveling };
}
