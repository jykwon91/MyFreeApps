import type { InstanceInfo } from "../../types/itemPages/instanceInfo";
import type { PreBisQuestStep } from "../../types/preBis/preBisQuestStep";
import type { PreBisRun } from "../../types/preBis/preBisRun";
import type { PreBisWay } from "../../types/preBis/preBisWay";

/** An item still wanted, with its ways. */
export interface PreBisWant {
  slot: string;
  itemId: number;
  name: string;
  ways: readonly PreBisWay[];
}

/** A recipe item still wanted (for a crafted pick or an enchant), with its ways. */
export interface PreBisRecipeWant {
  forName: string;
  itemId: number;
  name: string;
  ways: readonly PreBisWay[];
}

interface Building {
  instance: InstanceInfo;
  drops: PreBisRun["drops"][number][];
  quests: PreBisRun["quests"][number][];
  recipes: PreBisRun["recipes"][number][];
  slots: Set<string>;
}

/**
 * The dungeons worth running, most upgrades first. A quest counts for a run
 * when any quest of its chain has to be done inside that dungeon.
 */
export function preBisRuns(
  wants: readonly PreBisWant[],
  recipes: readonly PreBisRecipeWant[],
  chains: ReadonlyMap<number, readonly PreBisQuestStep[]>,
  instances: ReadonlyMap<number, InstanceInfo>,
): PreBisRun[] {
  const runs = new Map<number, Building>();
  const run = (instance: InstanceInfo): Building => {
    let found = runs.get(instance.id);
    if (!found) {
      found = { instance, drops: [], quests: [], recipes: [], slots: new Set() };
      runs.set(instance.id, found);
    }
    return found;
  };

  for (const { slot, itemId, name, ways } of wants) {
    for (const way of ways) {
      if (way.kind === "boss" && !way.raid) {
        const into = run(way.instance);
        // One line per item and dungeon: the best dropper is listed first.
        if (!into.drops.some((d) => d.itemId === itemId)) into.drops.push({ slot, itemId, name, mob: way.mob, chance: way.chance });
        into.slots.add(slot);
      }
      if (way.kind === "quest" && !way.raid) {
        const inside = new Set((chains.get(way.questId) ?? []).flatMap((s) => (s.instanceId === null ? [] : [s.instanceId])));
        for (const id of inside) {
          const instance = instances.get(id);
          if (!instance || instance.kind !== "dungeon") continue;
          const into = run(instance);
          let quest = into.quests.find((q) => q.questId === way.questId);
          if (!quest) {
            quest = { questId: way.questId, title: way.title, rewards: [] };
            into.quests.push(quest);
          }
          quest.rewards = [...quest.rewards, { slot, itemId, name, proof: way.reward }];
          into.slots.add(slot);
        }
      }
    }
  }
  // Recipes ride along on runs; a recipe alone doesn't make a run.
  for (const { forName, itemId, name, ways } of recipes) {
    for (const way of ways) {
      if (way.kind !== "boss" || way.raid) continue;
      const into = runs.get(way.instance.id);
      if (into && !into.recipes.some((r) => r.itemId === itemId)) into.recipes.push({ forName, itemId, name, mob: way.mob, chance: way.chance });
    }
  }

  return [...runs.values()]
    .map(({ slots, ...rest }) => ({ ...rest, slots: slots.size }))
    .sort(
      (a, b) =>
        b.slots - a.slots ||
        b.quests.length + b.drops.length - (a.quests.length + a.drops.length) ||
        a.instance.name.localeCompare(b.instance.name),
    );
}
