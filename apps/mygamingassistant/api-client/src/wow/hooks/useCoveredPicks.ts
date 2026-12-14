import { useMemo } from "react";
import { scorer, scorerWeights } from "../gear/rankGear";
import { withEquipStats } from "../gear/withEquipStats";
import { coveredPicks } from "../lib/preBis/coveredPicks";
import { characterClassId } from "../lib/character/characterClassId";
import { useSelectedCharacter } from "./useSelectedCharacter";
import type { GearDataState } from "../types/gearDataState";
import type { GearSettings } from "../types/gearSettings";
import type { PreBisPlan } from "../types/preBis/preBisPlan";

const NONE: ReadonlyMap<number, string> = new Map();

/** The plan's picks the selected character has no need to get, when the page is showing their class. */
export function useCoveredPicks(data: GearDataState, plan: PreBisPlan | null, settings: GearSettings): ReadonlyMap<number, string> {
  const { character } = useSelectedCharacter();
  const { classId, specId } = settings;
  return useMemo(() => {
    if (!character || !plan || data.status !== "ready" || characterClassId(character.class_name) !== classId) return NONE;
    const score = scorer({ classId, specId }, false);
    const { list, gear } = data;
    return coveredPicks({
      character,
      plan,
      gear,
      items: list.byId,
      weights: scorerWeights({ classId, specId }, false),
      score: (item) => score(withEquipStats(item, gear.equipStats), list.clientBuild),
    });
  }, [character, plan, data, classId, specId]);
}
