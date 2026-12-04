import { roleFor } from "../../data/classes";
import { DRAIN_TANK_WEIGHTS, WARLOCK_PVP_WEIGHTS } from "../../data/builds/playstyleWeights";
import { scorer, weightsScorer, type ItemScorer } from "../../gear/rankGear";
import { statSearchWeights, type SearchStat } from "./statSearchWeights";
import { surviveWeights } from "./surviveWeights";
import type { PlaystyleId } from "../../types/builds/playstyleId";
import type { GearSettings } from "../../types/gearSettings";

/** How a playstyle scores an item for these settings. */
export function playstyleScorer(id: PlaystyleId, settings: GearSettings, leveling: boolean, stat: SearchStat): ItemScorer {
  const role = roleFor(settings.classId, settings.specId);
  switch (id) {
    case "spec":
      return scorer(settings, leveling);
    case "survive":
      return weightsScorer(surviveWeights(settings.classId), role);
    case "drain":
      return weightsScorer(DRAIN_TANK_WEIGHTS, role);
    case "pvp":
      return weightsScorer(WARLOCK_PVP_WEIGHTS, role);
    case "stat":
      return weightsScorer(statSearchWeights(stat), role);
  }
}
