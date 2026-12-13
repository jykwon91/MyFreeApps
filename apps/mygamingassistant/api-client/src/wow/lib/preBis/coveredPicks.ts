/** The plan's picks there's no need to get: what's worn in their slot scores as high or higher. Pure. */
import { pickTargets, type PickInput } from "./pickTargets";

/** Pick's item id -> the name of the worn piece that covers it. */
export function coveredPicks(input: PickInput): ReadonlyMap<number, string> {
  return new Map(
    pickTargets(input).flatMap(({ pick, over }): [number, string][] =>
      over.worn && over.score !== null && pick.ranked.score <= over.score ? [[pick.ranked.item.id, over.worn.name]] : [],
    ),
  );
}
