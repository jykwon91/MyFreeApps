import type { CraftingRank } from "../data/professions/crafting/craftingTrainers";
import { ROW_STATE, type RowState } from "../types/craftRowState";
import type { ResolvedRouteEntry } from "../types/crafting";
import type { RouteItem } from "../types/routeItem";

/** Where a row sits against your skill; `current` is the index of your row, null = no skill given. */
export function stateOf(index: number, current: number | null): RowState {
  if (current === null || index > current) return ROW_STATE.ahead;
  return index === current ? ROW_STATE.current : ROW_STATE.done;
}

/**
 * The route in the order it is shown: each rank-up banner before the row it is needed in, the specialization fork (when
 * `forkSkill` is given) before the first row past that skill, and each recipe row with its state and whether it makes a tool a
 * later row needs.
 */
export function routeItems(entries: readonly ResolvedRouteEntry[], ranks: readonly CraftingRank[], current: number | null, forkSkill: number | null = null): RouteItem[] {
  const tools = new Set(entries.flatMap((e) => (e.kind === "craft" && e.recipe.tool ? [e.recipe.tool.id] : [])));
  const pending = [...ranks];
  const items: RouteItem[] = [];
  let forkShown = forkSkill === null;
  entries.forEach((entry, index) => {
    while (pending.length && pending[0].skill < entry.step.to) {
      items.push({ kind: "rank", rank: pending.shift() as CraftingRank });
    }
    if (!forkShown && forkSkill !== null && forkSkill < entry.step.to) {
      forkShown = true;
      items.push({ kind: "fork" });
    }
    const makesTool = entry.kind === "craft" && entry.recipe.creates !== undefined && tools.has(entry.recipe.creates.id);
    items.push({ kind: "entry", entry, state: stateOf(index, current), makesTool });
  });
  return items;
}
