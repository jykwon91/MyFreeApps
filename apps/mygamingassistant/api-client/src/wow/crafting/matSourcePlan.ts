import type { CraftPlace } from "../types/craftPlace";
import type { MatSourcePlan } from "../types/matSourcePlan";
import { hasSources } from "../food/recipeSources";
import { isGathered, soldToYou } from "./matSources";

/** What a material's panel says first: make it yourself, or where else it comes from. */
export function matSourcePlan(itemId: number, place: CraftPlace, professionLabel: string): MatSourcePlan {
  const madeBy = place.file.madeBy[String(itemId)] ?? null;
  const sources = place.sources.reagent(itemId);
  const own = madeBy === professionLabel;
  return {
    sources,
    madeBy,
    makeOnly: own && !isGathered(sources),
    alsoMake: own,
    // A vendor sells it (Copper Rod): no need to send you to a Blacksmith.
    askMaker: madeBy !== null && !own && !soldToYou(sources, place.faction),
    known: hasSources(sources) || madeBy !== null,
  };
}
