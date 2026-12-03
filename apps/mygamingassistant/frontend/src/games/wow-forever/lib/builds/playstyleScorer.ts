import { roleFor } from "@/games/wow-forever/data/classes";
import { DRAIN_TANK_WEIGHTS, WARLOCK_PVP_WEIGHTS } from "@/games/wow-forever/data/builds/playstyleWeights";
import { scorer, weightsScorer, type ItemScorer } from "@/games/wow-forever/gear/rankGear";
import { statSearchWeights, type SearchStat } from "@/games/wow-forever/lib/builds/statSearchWeights";
import { surviveWeights } from "@/games/wow-forever/lib/builds/surviveWeights";
import type { PlaystyleId } from "@/games/wow-forever/types/builds/playstyleId";
import type { GearSettings } from "@/games/wow-forever/types/gearSettings";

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
