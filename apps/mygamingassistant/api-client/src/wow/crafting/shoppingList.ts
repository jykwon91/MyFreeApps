import { SHOPPING_TEXT } from "../data/professions/crafting/shoppingText";
import { expectedCrafts } from "./craftRoute";
import type { CraftingFile, CraftReagent, CraftRecipe, ResolvedRouteEntry, ShoppingLine } from "../types/crafting";

export interface ShoppingList {
  /** Everything to buy, farm or get made, in the order the route first uses it. */
  buy: ShoppingLine[];
  /** What you craft yourself on the way beyond what the route makes (extra bolts). Its materials are in `buy`. */
  make: ShoppingLine[];
  /** Bars to smelt with Mining (Blacksmithing). Their ore is in `buy`. */
  smelt: ShoppingLine[];
}

interface Tally {
  names: Map<number, string>;
  counts: Map<number, number>;
}

function add(tally: Tally, reagent: CraftReagent, times: number): void {
  if (!tally.names.has(reagent.id)) tally.names.set(reagent.id, reagent.name);
  tally.counts.set(reagent.id, (tally.counts.get(reagent.id) ?? 0) + reagent.count * times);
}

/** The recipe a profession makes an item with — the lowest-skill one. */
export function makerOf(itemId: number, recipes: readonly CraftRecipe[]): CraftRecipe | undefined {
  return recipes
    .filter((r) => r.creates?.id === itemId)
    .sort((a, b) => a.yellow - b.yellow)[0];
}

/**
 * Materials for the route from `fromSkill` on (the whole route when null).
 *
 * Items this profession makes itself (bolts of cloth, Mote of Magic) are not
 * bought: the route's own crafts of them count first, and any still short
 * are made from their raw materials, which go on the buy list. Bars the data
 * lists a Mining smelt for are smelted the same way, from ore. What `gathered`
 * says is gathered (leather, skinned — though Leatherworking can make it from
 * scraps) is bought or farmed like anything else. `buyInstead` (the price
 * book's rule) names the self-made items to buy rather than make, so the list
 * matches how the route priced them.
 */
export function shoppingList(
  entries: readonly ResolvedRouteEntry[],
  fromSkill: number | null,
  data: Pick<CraftingFile, "madeBy" | "recipes" | "smelting">,
  professionName: string,
  gathered: (itemId: number) => boolean = () => false,
  buyInstead: (itemId: number) => string | null = () => null,
): ShoppingList {
  const start = fromSkill ?? 1;
  const need: Tally = { names: new Map(), counts: new Map() };
  const produced = new Map<number, number>();

  for (const entry of entries) {
    if (entry.kind !== "craft" || entry.step.to <= start) continue;
    const crafts = expectedCrafts(entry.recipe, Math.max(entry.step.from, start), entry.step.to);
    for (const reagent of entry.recipe.reagents) add(need, reagent, crafts);
    const made = entry.recipe.creates;
    if (made) produced.set(made.id, (produced.get(made.id) ?? 0) + made.count * crafts);
  }

  const smelts = new Map((data.smelting ?? []).flatMap((r) => (r.creates ? [[r.creates.id, r] as const] : [])));
  const ownMade = (id: number) => data.madeBy[String(id)] === professionName && !gathered(id);
  const buyNotes = new Map<number, string>();
  const bought = (id: number): boolean => {
    if (!ownMade(id) && !smelts.has(id)) return false;
    if (!buyNotes.has(id)) {
      const note = buyInstead(id);
      if (note) buyNotes.set(id, note);
    }
    return buyNotes.has(id);
  };
  const make: ShoppingLine[] = [];
  const smelt: ShoppingLine[] = [];
  // Expanding one self-made item can need another (Mooncloth needs Felcloth), so repeat until nothing is short.
  const expanded = new Set<number>();
  for (let changed = true; changed; ) {
    changed = false;
    for (const [id, count] of need.counts) {
      const smeltWith = smelts.get(id);
      if ((!ownMade(id) && !smeltWith) || bought(id) || expanded.has(id)) continue;
      expanded.add(id);
      changed = true;
      const short = count - (produced.get(id) ?? 0);
      const maker = smeltWith ?? makerOf(id, data.recipes);
      if (short <= 0 || !maker?.creates) continue;
      const batches = Math.ceil(short / maker.creates.count);
      for (const reagent of maker.reagents) add(need, reagent, batches);
      const line: ShoppingLine = {
        id,
        name: need.names.get(id) ?? maker.creates.name,
        count: short,
        makesFrom: maker.reagents.map((r) => ({ ...r, count: r.count * batches })),
      };
      if (smeltWith) smelt.push({ ...line, smeltSkill: smeltWith.skill });
      else make.push(line);
      break;
    }
  }

  const buy: ShoppingLine[] = [];
  for (const [id, count] of need.counts) {
    const note = bought(id) ? buyNotes.get(id) : undefined;
    // What the route's own crafts make is not bought.
    const toBuy = note ? count - (produced.get(id) ?? 0) : count;
    if (toBuy <= 0 || (!note && (ownMade(id) || smelts.has(id)))) continue;
    // Your own profession's gathered mats (leather) aren't "made by" anyone else.
    const maker = data.madeBy[String(id)];
    const madeBy = maker === professionName ? undefined : maker;
    buy.push({ id, name: need.names.get(id) ?? `Item ${id}`, count: toBuy, ...(madeBy ? { madeBy } : {}), ...(note ? { buyNote: note } : {}) });
  }
  return { buy, make, smelt };
}

function madeByNote(line: ShoppingLine): string {
  if (!line.madeBy) return "";
  return ` (${line.madeBy})`;
}

/** The list as plain text, for pasting into notes or chat — with where to get each item when `where` is given. */
export function shoppingListText(list: ShoppingList, where?: (line: ShoppingLine) => string): string {
  const lines = list.buy.map((l) => `${l.count}x ${l.name}${where ? ` — ${where(l)}` : madeByNote(l)}${l.buyNote ? SHOPPING_TEXT.buyNote(l.buyNote) : ""}`);
  for (const l of list.make) {
    const from = (l.makesFrom ?? []).map((r) => `${r.count}x ${r.name}`).join(", ");
    lines.push(`Make ${l.count}x ${l.name} (from ${from})`);
  }
  for (const l of list.smelt) {
    const from = (l.makesFrom ?? []).map((r) => `${r.count}x ${r.name}`).join(", ");
    lines.push(`Smelt ${l.count}x ${l.name} (Mining ${l.smeltSkill}, from ${from})`);
  }
  return lines.join("\n");
}
