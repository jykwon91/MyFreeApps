import { MAX_FARM_DEPTH, TRANSMUTE_PREFIX } from "@/games/wow-forever/data/farm/farmConfig";
import { farmCraftOf } from "@/games/wow-forever/lib/farm/farmCraftOf";
import { farmSourcesOf, hasUnlimitedVendor, hasWayWithoutCrafting } from "@/games/wow-forever/lib/farm/farmSources";
import type { CraftReagent } from "@/games/wow-forever/types/crafting";
import type { FarmMaterial } from "@/games/wow-forever/types/farm/farmMaterial";
import type { FarmPlanInput } from "@/games/wow-forever/types/farm/farmPlanInput";

/**
 * Whether the material's ingredients get their own sections: always when
 * crafting is the only way to get it; also when your own profession makes it
 * (bolts), unless it's a transmute, skinned, or a vendor always has it.
 */
function expands({ craft, sources, drop }: FarmMaterial, faction: FarmPlanInput["faction"]): boolean {
  if (!craft) return false;
  if (!hasWayWithoutCrafting(sources, drop, faction)) return true;
  if (!craft.own || craft.recipe.startsWith(TRANSMUTE_PREFIX)) return false;
  return sources.skinning === null && !hasUnlimitedVendor(sources, faction);
}

/** Whether `from` is made, through the sections already broken down, from `target`. */
function isMadeFrom(found: ReadonlyMap<number, FarmMaterial>, from: number, target: number): boolean {
  const material = found.get(from);
  if (!material?.expanded || !material.craft) return false;
  return material.craft.reagents.some((r) => r.id === target || isMadeFrom(found, r.id, target));
}

/**
 * Adds up each section's amount from the recipe down. A material's total is
 * known before it's split into ingredients, so the number of crafts is rounded
 * up once, however many things need it.
 */
function addAmounts(found: ReadonlyMap<number, FarmMaterial>, reagents: readonly CraftReagent[]): void {
  const ingredientsOf = (m: FarmMaterial) => (m.expanded && m.craft ? m.craft.reagents : []);
  // How many broken-down materials still have to pass their amount on to each section.
  const waiting = new Map<number, number>();
  for (const material of found.values()) {
    for (const child of ingredientsOf(material)) waiting.set(child.id, (waiting.get(child.id) ?? 0) + 1);
  }
  for (const reagent of reagents) found.get(reagent.id)!.need += reagent.count;
  const ready = [...found.values()].filter((m) => !waiting.has(m.id));
  for (let material = ready.pop(); material; material = ready.pop()) {
    for (const child of ingredientsOf(material)) {
      const section = found.get(child.id)!;
      section.need += child.count * Math.ceil(material.need / material.craft!.count);
      const left = waiting.get(child.id)! - 1;
      waiting.set(child.id, left);
      if (left === 0) ready.push(section);
    }
  }
}

/**
 * The page's sections: the recipe's materials in its order, each material you
 * make followed by what goes into it. A material needed twice has one section
 * with the amounts added up.
 */
export function buildFarmPlan(input: FarmPlanInput): FarmMaterial[] {
  const found = new Map<number, FarmMaterial>();
  const looped = new Set<number>();

  function section(reagent: CraftReagent): FarmMaterial {
    const existing = found.get(reagent.id);
    if (existing) return existing;
    const material: FarmMaterial = {
      id: reagent.id,
      name: reagent.name,
      need: 0,
      direct: false,
      neededFor: [],
      sources: farmSourcesOf(reagent.id, input),
      drop: input.data.farm.drop(reagent.id),
      craft: farmCraftOf(reagent.id, input),
      expanded: false,
      loop: false,
    };
    found.set(reagent.id, material);
    return material;
  }

  function visit(reagent: CraftReagent, parent: FarmMaterial | null, ancestors: ReadonlySet<number>) {
    const material = section(reagent);
    if (!parent) material.direct = true;
    else if (!material.neededFor.includes(parent.name)) material.neededFor.push(parent.name);

    const { craft } = material;
    if (!craft || !expands(material, input.faction)) return;
    const path = new Set(ancestors).add(reagent.id);
    if (craft.reagents.some((r) => path.has(r.id) || isMadeFrom(found, r.id, reagent.id))) {
      looped.add(reagent.id);
      return;
    }
    if (path.size > MAX_FARM_DEPTH) return;
    material.expanded = true;
    for (const child of craft.reagents) visit(child, material, path);
  }

  for (const reagent of input.entry.reagents) visit(reagent, null, new Set());
  addAmounts(found, input.entry.reagents);
  // Broken down by another route: no "not broken down" note.
  for (const id of looped) found.get(id)!.loop = !found.get(id)!.expanded;
  // A Map keeps the order the sections were first reached.
  return [...found.values()];
}
