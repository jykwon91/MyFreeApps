import { yardsBetween } from "../../worldMap/geometry";
import type { PreBisStop } from "../../types/preBis/preBisStop";
import type { WorldPoint } from "../../types/worldMap";

/** A stop with its position in world yards. */
export interface PlacedStop extends PreBisStop {
  continent: number;
  world: WorldPoint;
}

function nearestFirst(from: WorldPoint, stops: readonly PlacedStop[]): PlacedStop[] {
  const left = [...stops];
  const out: PlacedStop[] = [];
  let at = from;
  while (left.length) {
    let best = 0;
    for (let i = 1; i < left.length; i += 1) if (yardsBetween(at, left[i].world) < yardsBetween(at, left[best].world)) best = i;
    const [next] = left.splice(best, 1);
    out.push(next);
    at = next.world;
  }
  return out;
}

/**
 * The order to visit them in: the start's continent first, so the sea is
 * crossed once, and on each continent the nearest stop next. A heuristic by
 * straight-line distance, not a proven shortest route.
 */
export function preBisRoute(start: { continent: number; world: WorldPoint }, stops: readonly PlacedStop[]): PlacedStop[] {
  const here = nearestFirst(start.world, stops.filter((s) => s.continent === start.continent));
  const away = [...new Set(stops.map((s) => s.continent))].filter((c) => c !== start.continent).sort((a, b) => a - b);
  return here.concat(
    away.flatMap((continent) => {
      const there = stops.filter((s) => s.continent === continent);
      return nearestFirst(there[0].world, there);
    }),
  );
}
