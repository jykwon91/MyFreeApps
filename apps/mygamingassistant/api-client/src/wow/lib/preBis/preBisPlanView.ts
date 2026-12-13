import { PRE_BIS_ROUTE_START } from "../../data/preBis/preBisConfig";
import { zoneToWorld } from "../../worldMap/geometry";
import { formulaOf } from "./formulaOf";
import { isPreRaidWay } from "./itemWays";
import { preBisRoute, type PlacedStop } from "./preBisRoute";
import { preBisRuns, type PreBisRecipeWant, type PreBisWant } from "./preBisRuns";
import type { PreBisItinerary } from "../../types/preBis/preBisItinerary";
import type { PreBisQuestStep } from "../../types/preBis/preBisQuestStep";
import type { PreBisPlan } from "../../types/preBis/preBisPlan";
import type { PreBisRun } from "../../types/preBis/preBisRun";
import type { PreBisSpot } from "../../types/preBis/preBisWay";
import type { PlayerFaction } from "../../types/worldMap";

export const enchantHaveId = (spell: number): string => `e:${spell}`;

/** The dungeon runs and travel order for what isn't ticked yet. */
export function preBisPlanView(plan: PreBisPlan, have: ReadonlySet<string>, faction: PlayerFaction): { runs: PreBisRun[]; route: PreBisItinerary[] } {
  const open = plan.slots.flatMap((s) => (s.pick && !have.has(String(s.pick.ranked.item.id)) ? [{ slot: s.label, choice: s.pick }] : []));
  const wants: PreBisWant[] = open.map(({ slot, choice }) => ({
    slot,
    itemId: choice.ranked.item.id,
    name: choice.ranked.item.name,
    ways: choice.ways,
  }));
  const recipes: PreBisRecipeWant[] = open.flatMap(({ choice }) => {
    const pattern = plan.patterns.get(choice.ranked.item.id);
    return pattern ? [{ forName: choice.ranked.item.name, itemId: pattern.itemId, name: pattern.name, ways: pattern.ways }] : [];
  });
  for (const { best } of plan.enchants) {
    const { recipe, formulaWays } = best;
    const formula = formulaOf(recipe.learn);
    if (have.has(enchantHaveId(recipe.spell)) || !formula) continue;
    recipes.push({ forName: recipe.name, itemId: formula.itemId, name: formula.name, ways: formulaWays });
  }
  const runs = preBisRuns(wants, recipes, plan.chains, plan.instances);

  const place = (key: string, spot: PreBisSpot | null, label: string): PlacedStop[] => {
    const zone = spot && plan.world.zoneById.get(spot.zoneId);
    if (!spot || !zone) return [];
    return [{ key, spot, label, continent: zone.continent, world: zoneToWorld(zone, spot.x, spot.y) }];
  };
  const startSpot = PRE_BIS_ROUTE_START[faction];
  const startZone = plan.world.zoneById.get(startSpot.zoneId);
  if (!startZone) return { runs, route: [] };
  let at = { continent: startZone.continent, world: zoneToWorld(startZone, startSpot.x, startSpot.y) };

  const seen = new Set<string>();
  const once = (stops: PlacedStop[]) =>
    stops.filter((s) => {
      if (seen.has(s.key)) return false;
      seen.add(s.key);
      return true;
    });
  // Blocks of stops that must stay in order, the block starting nearest first.
  const inBlocks = (blocks: PlacedStop[][]) => {
    const left = blocks.filter((block) => block.length > 0);
    const out: PlacedStop[] = [];
    while (left.length) {
      const [first] = preBisRoute(at, left.map((block) => block[0]));
      const [block] = left.splice(left.findIndex((b) => b[0] === first), 1);
      out.push(...block);
      at = block[block.length - 1];
    }
    return out;
  };
  const giverStop = (step: PreBisQuestStep) =>
    step.giver && !step.giver.insideDungeon ? place(`give:${step.questId}`, step.giver.spot, `Pick up "${step.title}" from ${step.giver.name}`) : [];
  const turnInStop = (step: PreBisQuestStep) =>
    step.turnIn ? place(`turn:${step.questId}`, step.turnIn.spot, `Turn in "${step.title}" to ${step.turnIn.name}`) : [];
  // A dungeon quest's chain: everything up to picking up the step done inside comes before the door, the rest after.
  const aroundDoor = (questId: number, instanceId: number) => {
    const chain = plan.chains.get(questId) ?? [];
    const inside = chain.findIndex((step) => step.instanceId === instanceId);
    const first = inside < 0 ? chain.length - 1 : inside;
    return {
      before: chain.flatMap((step, i) => {
        if (i < first) return [...giverStop(step), ...turnInStop(step)];
        return i === first ? giverStop(step) : [];
      }),
      after: chain.slice(first).flatMap((step, i) => [...(i === 0 ? [] : giverStop(step)), ...turnInStop(step)]),
    };
  };

  // Dungeons on the continent you start on first, so the sea is crossed once; within that, most upgrades first.
  const continentOf = (run: PreBisRun) => plan.world.zoneById.get(run.instance.entrance?.zoneId ?? 0)?.continent;
  const inOrder = [...runs].sort((a, b) => Number(continentOf(a) !== at.continent) - Number(continentOf(b) !== at.continent));
  const later: PlacedStop[][] = [];
  const route: PreBisItinerary[] = inOrder.map((run) => {
    const around = run.quests.map((q) => aroundDoor(q.questId, run.instance.id));
    // Each chain keeps its own order; the nearest chain goes first.
    const before = inBlocks(around.map((a) => once(a.before)));
    const door = place(`door:${run.instance.id}`, run.instance.entrance, `Run ${run.instance.name}`);
    if (door.length) at = door[0];
    // A hand-in across the sea waits until you're next over there.
    const here = (stop: PlacedStop) => stop.continent === at.continent;
    const after = inBlocks(around.map((a) => once(a.after.filter(here))));
    later.push(...around.map((a) => a.after.filter((stop) => !here(stop))));
    return { title: run.instance.name, stops: [...before, ...door, ...after] };
  });

  // Everything not tied to a run: the quests out in the world (each chain in its own order) and vendors.
  const inRuns = new Set(runs.flatMap((r) => [...r.drops, ...r.quests.flatMap((q) => q.rewards)].map((x) => x.itemId)));
  const errands: PlacedStop[][] = open
    .filter(({ choice }) => !inRuns.has(choice.ranked.item.id))
    .map(({ choice }) => {
      const way = choice.ways.find(isPreRaidWay);
      if (way?.kind === "quest") {
        return (plan.chains.get(way.questId) ?? []).flatMap((step) => [
          ...(step.giver ? place(`give:${step.questId}`, step.giver.spot, `Pick up "${step.title}" from ${step.giver.name}`) : []),
          ...(step.turnIn ? place(`turn:${step.questId}`, step.turnIn.spot, `Turn in "${step.title}" to ${step.turnIn.name}`) : []),
        ]);
      }
      if (way?.kind === "vendor") return place(`buy:${way.vendor}`, way.spot, `Buy ${choice.ranked.item.name} from ${way.vendor}`);
      if (way?.kind === "reputation") {
        const [vendor] = way.vendors;
        return vendor ? place(`buy:${vendor.name}`, vendor.spot, `${vendor.name} sells ${choice.ranked.item.name} at ${way.rank}`) : [];
      }
      if (way?.kind === "drop") return place(`farm:${choice.ranked.item.id}`, way.spot, `Farm ${way.mob} for ${choice.ranked.item.name}`);
      return [];
    })
    .filter((block) => block.length > 0);
  const blocks = inBlocks([...later, ...errands].map(once));
  if (blocks.length) route.push({ title: "Out in the world", stops: blocks });
  return { runs, route: markCrossings(route.filter((leg) => leg.stops.length > 0), startZone.continent, plan) };
}

function markCrossings(route: PreBisItinerary[], start: number, plan: PreBisPlan): PreBisItinerary[] {
  let continent = start;
  return route.map((leg) => ({
    ...leg,
    stops: leg.stops.map((stop) => {
      const next = plan.world.zoneById.get(stop.spot.zoneId)?.continent ?? continent;
      const crossesSea = next !== continent;
      continent = next;
      return { ...stop, crossesSea };
    }),
  }));
}
